import { transitionPhase } from './phaseService.js'
import {
    areAllNonSelectorPlayersSelected,
    autoPickCzarCard,
    autoSelectMissingPlayerCards,
    cancelStartingPhase,
    finalizeRound,
    findPlayer,
    getCurrentRound,
    getCzarId,
    isEveryoneReady,
    lockPlayerSelection,
    pickCzarCard,
    planNextTurn,
    prepareGame,
    selectPlayerCard,
    setRound,
} from './gameService.js'
import { resolveCzarRatingAndBroadcast, startCzarRatingFlow } from './czarRatingService.js'
import { phaseTimer, roundTimer } from '../utils/timers.js'
import {
    clearSelectionLockTimer,
    clearSelectionLockTimers,
    getSelectionLockDelayMs,
    getSelectionLockInfo,
    hasActiveSelectionLocks,
    scheduleSelectionLockTimer,
} from '../utils/selectionLockTimers.js'
import { shuffle } from '../utils/random.js'
import { safe } from '../utils/safe.js'
import { isDevStage, envFlag } from '../utils/env.js'
import { PHASE_DEFAULT_DURATIONS } from '../config/phaseDurations.js'
import { OTHER_LOCK_BOOST_MS, SELF_LOCK_BOOST_MS } from '../config/player.js'
import { emitHands, emitPlayersUpdated, emitRoundUpdated, publicRound } from '../io/emitters.js'
import type { Games, Phase } from '../types/Room.js'
import type { BaseCard } from '../types/Cards.js'

type Ctx = { io: any, games: Games, lobbyId: string }

const shouldSkipIntro = () => isDevStage() && envFlag('DEV_SKIP_INTRO')

export const schedulePhaseTimer = ({ io, lobbyId, phase, durationMs, onTimeout }: {
    io: any, lobbyId: string, phase: string, durationMs?: number, onTimeout?: () => unknown
}) => {
    const timer = phaseTimer.schedule({
        io,
        lobbyId,
        label: phase,
        durationMs: durationMs ?? PHASE_DEFAULT_DURATIONS[phase],
        onTimeout,
    })
    if (timer) io.to(lobbyId).emit('room:phase-timer', { phase, ...timer })
    else phaseTimer.clear(lobbyId)
    return timer
}

export const returnToLobbyFromStarting = ({ io, games, lobbyId, error }: Ctx & { error?: string }) => {
    phaseTimer.clear(lobbyId)
    const res = cancelStartingPhase({ games, lobbyId })
    if ('error' in res) return
    io.to(lobbyId).emit('room:phase-changed', { phase: res.game.phase })
    emitPlayersUpdated(io, res.game)
    if (error) io.to(lobbyId).emit('room:start-failed', { error })
}

export const handleStartIntroFlow = ({ io, games, lobbyId }: Ctx) => {
    const game = games.get(lobbyId)
    if (game?.phase !== 'starting' || !isEveryoneReady(game)) return

    const prepRes = prepareGame({ games, lobbyId })
    if ('error' in prepRes) return returnToLobbyFromStarting({ io, games, lobbyId, error: prepRes.error })

    phaseTimer.clear(lobbyId)
    emitHands(io, game)
    if ('error' in transitionPhase({ games, io, lobbyId, to: 'intro' })) return

    if (shouldSkipIntro()) {
        startNextTurn({ io, games, lobbyId })
        return
    }
    schedulePhaseTimer({
        io,
        lobbyId,
        phase: 'intro',
        onTimeout: () => {
            if (games.get(lobbyId)?.phase === 'intro') startNextTurn({ io, games, lobbyId })
        },
    })
}

export const startNextTurn = ({ io, games, lobbyId, durationMs = 0 }: Ctx & { durationMs?: number }) => {
    phaseTimer.clear(lobbyId)
    const plan = planNextTurn({ games, lobbyId })
    if ('error' in plan) return plan
    if (plan.done) return startResultsPhase({ io, games, lobbyId })

    if (games.get(lobbyId)?.phase !== 'board') {
        transitionPhase({ games, io, lobbyId, to: 'board' })
    }

    const res = startRoundFlow({ io, games, lobbyId, round: plan.turn, czarId: plan.czarId, durationMs })
    if ('error' in res) return startResultsPhase({ io, games, lobbyId })
    return res
}

const startResultsPhase = ({ io, games, lobbyId }: Ctx) => {
    const res = transitionPhase({ games, io, lobbyId, to: 'results' })
    const game = games.get(lobbyId)
    if (game) emitPlayersUpdated(io, game)
    return res
}

export const startRoundFlow = ({ io, games, lobbyId, round, czarId = null, durationMs = 0 }: Ctx & {
    round: number, czarId?: string | null, durationMs?: number
}) => {
    clearSelectionLockTimers(lobbyId)

    const setRes = setRound({ games, lobbyId, to: round, czarId })
    if ('error' in setRes) return setRes
    const { game } = setRes
    emitRoundUpdated(io, game)

    const roundDurationMs = Number(durationMs) > 0 ? Number(durationMs) : game.settings.roundTimeMs
    const timer = roundTimer.schedule({
        io,
        lobbyId,
        label: game.currentRound,
        durationMs: roundDurationMs,
        onTimeout: () => startCzarWhenLocksSettled({ io, games, lobbyId }),
    })

    io.to(lobbyId).emit('board:round-started', {
        currentRound: publicRound(setRes.round, game.phase),
        roundNumber: game.currentRound,
        gameRound: game.gameRound,
        durationMs: timer.durationMs,
        expiresAt: timer.expiresAt,
    })
    emitPlayersUpdated(io, game)
    return { game, round: setRes.round }
}

const startCzarWhenLocksSettled = ({ io, games, lobbyId }: Ctx) => {
    if (games.get(lobbyId)?.phase !== 'board') return
    if (hasActiveSelectionLocks(lobbyId)) {
        setTimeout(safe('lock-wait', () => startCzarWhenLocksSettled({ io, games, lobbyId })), Math.max(50, getSelectionLockDelayMs(lobbyId)))
        return
    }
    startCzarPhase({ io, games, lobbyId })
}

export const tryStartCzarIfReady = ({ io, games, lobbyId }: Ctx) => {
    const game = games.get(lobbyId)
    if (!game || !areAllNonSelectorPlayersSelected(game) || hasActiveSelectionLocks(lobbyId)) return
    startCzarPhase({ io, games, lobbyId })
}

export const submitSelection = ({ io, games, lobbyId, playerId, cards, lockMs }: Ctx & {
    playerId: string, cards: BaseCard[], lockMs: number
}) => {
    const res = selectPlayerCard({ games, lobbyId, playerId, cards })
    if ('error' in res) return res

    const lockInfo = scheduleSelectionLockTimer({
        lobbyId,
        playerId,
        delayMs: lockMs,
        onTimeout: () => lockSelection({ io, games, lobbyId, playerId }),
    })
    io.to(lobbyId).emit('board:player-card-selected', {
        playerId,
        selectionLockDurationMs: lockInfo.durationMs,
        selectionLockExpiresAt: lockInfo.expiresAt,
    })
    tryStartCzarIfReady({ io, games, lobbyId })
    return res
}

export const lockSelection = ({ io, games, lobbyId, playerId }: Ctx & { playerId: string }) => {
    const res = lockPlayerSelection({ games, lobbyId, playerId })
    if (!('error' in res)) io.to(lobbyId).emit('board:player-card-locked', { playerId })
    tryStartCzarIfReady({ io, games, lobbyId })
}

export const boostSelectionLock = ({ io, games, lobbyId, boosterId, playerId }: Ctx & { boosterId: string, playerId: string }) => {
    const game = games.get(lobbyId)
    if (game?.phase !== 'board') return { error: 'invalid_phase' }
    const round = getCurrentRound(game)
    if (!round) return { error: 'round_not_found' }
    if (boosterId === round.cardSelector?.player) return { error: 'czar_blocked' }

    const entry = round.playerSelectedCards?.find((e) => e.playerId === playerId)
    if (!entry || entry.locked) return { error: 'not_pending' }
    const lockInfo = getSelectionLockInfo({ lobbyId, playerId })
    if (!lockInfo?.expiresAt) return { error: 'no_lock' }

    const boostMs = boosterId === playerId ? SELF_LOCK_BOOST_MS : OTHER_LOCK_BOOST_MS
    const remainingMs = Math.max(0, lockInfo.expiresAt - Date.now() - boostMs)
    if (remainingMs <= 0) {
        clearSelectionLockTimer({ lobbyId, playerId })
        lockSelection({ io, games, lobbyId, playerId })
        return { ok: true, locked: true }
    }

    const next = scheduleSelectionLockTimer({
        lobbyId,
        playerId,
        delayMs: remainingMs,
        onTimeout: () => lockSelection({ io, games, lobbyId, playerId }),
    })
    io.to(lobbyId).emit('board:player-card-lock-boost', {
        playerId,
        selectionLockDurationMs: next.durationMs,
        selectionLockExpiresAt: next.expiresAt,
    })
    return { ok: true }
}

export const startCzarPhase = ({ io, games, lobbyId, durationMs }: Ctx & { durationMs?: number }) => {
    const game = games.get(lobbyId)
    if (!game) return
    clearSelectionLockTimers(lobbyId)
    if (game.phase !== 'czar' && 'error' in transitionPhase({ games, io, lobbyId, to: 'czar' })) return

    autoSelectMissingPlayerCards({ games, lobbyId })
    const round = getCurrentRound(game)
    if (!round) return
    round.playerSelectedCards = shuffle(round.playerSelectedCards ?? [])
    emitRoundUpdated(io, game)

    if (!findPlayer(game, getCzarId(game))) {
        completeCzarPick({ io, games, lobbyId, auto: true })
        return
    }

    schedulePhaseTimer({
        io,
        lobbyId,
        phase: 'czar',
        durationMs: Number(durationMs) > 0 ? Number(durationMs) : game.settings.czarPickTimeMs,
        onTimeout: () => completeCzarPick({ io, games, lobbyId, auto: true }),
    })
}

export const completeCzarPick = ({ io, games, lobbyId, playerId, entry, auto = false }: Ctx & {
    playerId?: string, entry?: { playerId: string }, auto?: boolean
}) => {
    const res = auto
        ? autoPickCzarCard({ games, lobbyId })
        : pickCzarCard({ games, lobbyId, playerId, entry })
    if ('error' in res) return res

    emitRoundUpdated(io, res.game)
    const finalized = finalizeRound({ games, lobbyId })
    if (!('error' in finalized)) emitHands(io, finalized.game, finalized.updatedPlayerIds)

    phaseTimer.clear(lobbyId)
    transitionPhase({ games, io, lobbyId, to: 'czar-result' })
    if (!auto) startCzarRatingFlow({ io, games, lobbyId })
    return { ok: true }
}

export const resumeLobbyTimers = ({ io, games, lobbyId, phaseMs, roundMs, locks }: Ctx & {
    phaseMs: number | null, roundMs: number | null, locks: { playerId: string, delayMs: number }[]
}) => {
    const game = games.get(lobbyId)
    const ctx = { io, games, lobbyId }
    const resumePhase = (phase: Phase, onTimeout: () => unknown) =>
        schedulePhaseTimer({ io, lobbyId, phase, durationMs: phaseMs ?? undefined, onTimeout })

    if (game.phase === 'starting') resumePhase('starting', () => returnToLobbyFromStarting(ctx))
    if (game.phase === 'intro') resumePhase('intro', () => startNextTurn(ctx))
    if (game.phase === 'czar') resumePhase('czar', () => completeCzarPick({ ...ctx, auto: true }))
    if (game.phase === 'board') {
        for (const { playerId, delayMs } of locks) {
            scheduleSelectionLockTimer({ lobbyId, playerId, delayMs, onTimeout: () => lockSelection({ ...ctx, playerId }) })
        }
        roundTimer.schedule({
            io,
            lobbyId,
            label: game.currentRound,
            durationMs: roundMs ?? 1000,
            onTimeout: () => startCzarWhenLocksSettled(ctx),
        })
    }

    const rating = getCurrentRound(game)?.czarRating
    if (game.phase === 'czar-result' && rating?.active) {
        const timer = phaseTimer.schedule({
            io,
            lobbyId,
            label: 'czar-rating',
            durationMs: phaseMs ?? 1000,
            onTimeout: () => resolveCzarRatingAndBroadcast(ctx),
        })
        rating.expiresAt = timer.expiresAt
    }
}

export const advanceTurn = ({ io, games, lobbyId, playerId }: Ctx & { playerId: string }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }
    if (game.phase !== 'czar-result') return { error: 'invalid_phase' }
    if (!getCurrentRound(game)) return { error: 'round_not_found' }
    if (getCzarId(game) !== playerId) return { error: 'not_card_selector' }

    const res = startNextTurn({ io, games, lobbyId })
    if ('error' in res) return res
    const phase = games.get(lobbyId)?.phase as Phase
    return phase === 'results' ? { ok: true, phase } : { ok: true, round: game.currentRound }
}
