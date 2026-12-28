import {
    createGame,
    findPlayer,
    getListedLobbies,
    givePlayerHand,
    isPasswordProtected,
    joinGame,
    updateLobbySettings,
} from '../services/gameService.js'
import { transitionPhase } from '../services/phaseService.js'
import {
    returnToLobbyFromStarting,
    schedulePhaseTimer,
    startCzarPhase,
    startNextTurn,
    startRoundFlow,
} from '../services/phaseFlowService.js'
import { leaveOtherLobbies, removePlayerFromLobby } from '../services/lobbyService.js'
import { trackJoin } from '../services/socketRoomService.js'
import { checkLobbyPassword, hashLobbyPassword } from '../services/lobbyAccessService.js'
import { RATE_LIMITS } from '../config/limits.js'
import { isDevStage } from '../utils/env.js'
import { selectionLockTimers } from '../state/store.js'
import { buildLobbySnapshot, lobbyListEntry, publicPlayer } from './emitters.js'
import { INVALID, isId, isLobbyId, isOptionalDuration, isPhase, isPlainObject, parseName } from './validate.js'
import { createTokenBucket } from './safeHandler.js'
import type { HandlerCtx } from './registerHandlers.js'

export const registerRoomHandlers = ({ io, socket, on, games, socketRooms }: HandlerCtx) => {
    const passwordAttempt = createTokenBucket(RATE_LIMITS.password)

    const memberLobby = (lobbyId: unknown) => {
        if (!isLobbyId(lobbyId)) return null
        const game = games.get(lobbyId)
        return game && findPlayer(game, socket.id) ? game : null
    }

    const enterRoom = (lobbyId: string) => {
        socket.join(lobbyId)
        trackJoin(socketRooms, socket.id, lobbyId)
    }

    on('room:create', async ({ hostName, language, settings, password }, reply) => {
        const parsed = parseName(hostName)
        if ('error' in parsed) return reply(parsed)
        const hashed = await hashLobbyPassword(password)
        if ('error' in hashed) return reply(hashed)

        leaveOtherLobbies({ io, games, socketRooms, socketId: socket.id })
        const res = createGame({ games, hostId: socket.id, hostName: parsed.name, language, settings, passwordHash: hashed.passwordHash })
        if ('error' in res) return reply(res)
        const { game } = res

        enterRoom(game.lobbyId)
        reply({
            lobbyId: game.lobbyId,
            phase: game.phase,
            host: game.host,
            selectedPacks: game.selectedPacks,
            settings: game.settings,
        })
    })

    on('room:join', async ({ lobbyId, name, language, password }, reply) => {
        if (!isLobbyId(lobbyId)) return reply(INVALID)
        const parsed = parseName(name)
        if ('error' in parsed) return reply(parsed)

        let existing = games.get(lobbyId)
        if (!existing) return reply({ error: 'not_found' })
        if (findPlayer(existing, socket.id)) return reply(buildLobbySnapshot(existing, socket.id))
        if (isPasswordProtected(existing)) {
            if (!passwordAttempt()) return reply({ error: 'rate_limited' })
            const access = await checkLobbyPassword(existing, password)
            if ('error' in access) return reply(access)
            existing = games.get(lobbyId)
            if (!existing) return reply({ error: 'not_found' })
        }
        if (!existing.settings.keepLobbyOpen && existing.phase !== 'lobby') return reply({ error: 'lobby_closed' })

        leaveOtherLobbies({ io, games, socketRooms, socketId: socket.id, keepLobbyId: lobbyId })
        const res = joinGame({ games, lobbyId, player: { id: socket.id, name: parsed.name, language } })
        if ('error' in res) return reply(res)
        const { game, player } = res

        if (!['lobby', 'starting'].includes(game.phase)) {
            givePlayerHand({ games, lobbyId, playerId: socket.id })
            socket.emit('room:player-cards-updated', { cards: player.white_cards })
        }

        enterRoom(lobbyId)
        socket.to(lobbyId).emit('room:player-joined', publicPlayer(player))
        reply(buildLobbySnapshot(game, socket.id))

        const round = game.rounds?.[game.currentRound]
        selectionLockTimers.get(lobbyId)?.forEach((info, playerId) => {
            if (!round?.playerSelectedCards?.some((entry) => entry.playerId === playerId)) return
            socket.emit('board:player-card-selected', {
                playerId,
                selectionLockDurationMs: info.durationMs,
                selectionLockExpiresAt: info.expiresAt,
                sync: true,
            })
        })
    })

    on('room:exists', ({ lobbyId }, reply) => {
        if (!isLobbyId(lobbyId)) return reply(INVALID)
        const game = games.get(lobbyId)
        if (!game) return reply({ error: 'not_found' })
        reply({
            ok: true,
            phase: game.phase,
            keepLobbyOpen: game.settings.keepLobbyOpen,
            joinable: game.settings.keepLobbyOpen || game.phase === 'lobby',
            playerCount: game.players.length,
            maxPlayers: game.settings.maxPlayers,
            passwordRequired: isPasswordProtected(game),
        })
    })

    on('room:list', (_payload, reply) => {
        reply({ lobbies: getListedLobbies(games).map(lobbyListEntry) })
    })

    on('room:state', ({ lobbyId }, reply) => {
        if (!isLobbyId(lobbyId)) return reply(INVALID)
        const game = memberLobby(lobbyId)
        if (!game) return reply({ error: 'not_found' })
        reply(buildLobbySnapshot(game, socket.id))
    })

    on('room:leave', ({ lobbyId }, reply) => {
        if (!isLobbyId(lobbyId)) return reply(INVALID)
        if (!memberLobby(lobbyId)) return reply({ error: 'not_found' })
        removePlayerFromLobby({ io, games, socketRooms, lobbyId, playerId: socket.id })
        reply({ ok: true })
    })

    on('room:kick', ({ lobbyId, playerId }, reply) => {
        if (!isLobbyId(lobbyId) || !isId(playerId)) return reply(INVALID)
        const game = games.get(lobbyId)
        if (!game) return reply({ error: 'not_found' })
        if (game.host !== socket.id) return reply({ error: 'not_host' })
        if (playerId === game.host || !findPlayer(game, playerId)) return reply({ error: 'invalid_player' })

        removePlayerFromLobby({ io, games, socketRooms, lobbyId, playerId })
        io.to(playerId).emit('room:kicked', { lobbyId })
        reply({ ok: true })
    })

    on('room:settings-update', async ({ lobbyId, settings, password }, reply) => {
        if (!isLobbyId(lobbyId) || !isPlainObject(settings)) return reply(INVALID)
        const canEdit = () => {
            const game = games.get(lobbyId)
            if (!game) return { error: 'not_found' }
            if (game.host !== socket.id) return { error: 'not_host' }
            if (game.phase !== 'lobby') return { error: 'invalid_phase' }
            return null
        }
        const denied = canEdit()
        if (denied) return reply(denied)
        const hashed = await hashLobbyPassword(password)
        if ('error' in hashed) return reply(hashed)
        const deniedAfterHash = canEdit()
        if (deniedAfterHash) return reply(deniedAfterHash)

        const res = updateLobbySettings({ games, lobbyId, settings, passwordHash: hashed.passwordHash })
        if ('error' in res) return reply(res)
        io.to(lobbyId).emit('room:settings-updated', { settings: res.settings })
        reply({ ok: true, settings: res.settings })
    })

    on('room:phase-set', ({ lobbyId, phase, durationMs, nextPhase }, reply) => {
        if (!isLobbyId(lobbyId) || !isPhase(phase) || !isOptionalDuration(durationMs)) return reply(INVALID)
        if (nextPhase !== undefined && nextPhase !== null && !isPhase(nextPhase)) return reply(INVALID)
        const game = games.get(lobbyId)
        if (!game) return reply({ error: 'not_found' })
        if (game.host !== socket.id) return reply({ error: 'not_host' })

        const ctx = { io, games, lobbyId, durationMs: durationMs ?? undefined }
        const res = phase === 'board' || phase === 'czar'
            ? (phase === 'board' ? devJumpToBoard(ctx) : devJumpToCzar(ctx))
            : setPhaseWithTimer({ ...ctx, phase, nextPhase })
        if (res && 'error' in res) return reply(res)
        reply(buildLobbySnapshot(game, socket.id))
    })

    const devJumpToBoard = ({ io, games, lobbyId, durationMs }) => {
        if (!isDevStage()) return { error: 'not_allowed' }
        const game = games.get(lobbyId)
        if (game.phase === 'czar-result' || game.phase === 'intro') return startNextTurn({ io, games, lobbyId, durationMs })
        if (game.phase !== 'board') return { error: 'invalid_transition', from: game.phase, to: 'board' }
        const czarId = game.rounds?.[game.currentRound]?.cardSelector?.player ?? null
        return startRoundFlow({ io, games, lobbyId, round: game.currentRound, czarId, durationMs })
    }

    const devJumpToCzar = ({ io, games, lobbyId, durationMs }) => {
        if (!isDevStage()) return { error: 'not_allowed' }
        const game = games.get(lobbyId)
        if (game.phase !== 'board' && game.phase !== 'czar') return { error: 'invalid_transition', from: game.phase, to: 'czar' }
        startCzarPhase({ io, games, lobbyId, durationMs })
        return null
    }

    const setPhaseWithTimer = ({ io, games, lobbyId, phase, durationMs, nextPhase }) => {
        const res = transitionPhase({ games, io, lobbyId, to: phase })
        if ('error' in res) return res

        schedulePhaseTimer({
            io,
            lobbyId,
            phase,
            durationMs,
            onTimeout: () => {
                if (phase === 'starting') return returnToLobbyFromStarting({ io, games, lobbyId })
                if (nextPhase) transitionPhase({ games, io, lobbyId, to: nextPhase })
            },
        })
        return res
    }
}
