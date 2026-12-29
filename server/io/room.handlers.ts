import {
    banPlayer,
    createGame,
    findPlayer,
    getListedLobbies,
    givePlayerHand,
    isBanned,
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
import { createKeyedBuckets, createTokenBucket } from '../utils/tokenBucket.js'
import type { Room } from '../types/Room.js'
import type { HandlerCtx } from './registerHandlers.js'

const guesses = createKeyedBuckets(RATE_LIMITS.guess)

export const registerRoomHandlers = ({ io, socket, playerId, on, games, socketRooms }: HandlerCtx) => {
    const passwordAttempt = createTokenBucket(RATE_LIMITS.password)

    const memberLobby = (lobbyId: unknown) => {
        if (!isLobbyId(lobbyId)) return null
        const game = games.get(lobbyId)
        return game && findPlayer(game, playerId) ? game : null
    }

    const lookupLobby = (lobbyId: string): Room | { error: string } => {
        if (!guesses.take(socket.data.ip)) return { error: 'rate_limited' }
        const game = games.get(lobbyId)
        if (!game) return { error: 'not_found' }
        guesses.refund(socket.data.ip)
        return game
    }

    const enterRoom = (lobbyId: string) => {
        socket.join(lobbyId)
        trackJoin(socketRooms, playerId, lobbyId)
    }

    on('room:create', async ({ hostName, language, settings, password }, reply) => {
        const parsed = parseName(hostName)
        if ('error' in parsed) return reply(parsed)
        const hashed = await hashLobbyPassword(password)
        if ('error' in hashed) return reply(hashed)

        if (!socket.connected) return

        leaveOtherLobbies({ io, games, socketRooms, playerId })
        const res = createGame({
            games,
            hostId: playerId,
            hostName: parsed.name,
            language,
            settings,
            passwordHash: hashed.passwordHash,
            deviceId: socket.data.deviceId,
        })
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

        const banned = (game: Room) => isBanned(game, { id: playerId, deviceId: socket.data.deviceId })
        let existing = lookupLobby(lobbyId)
        if ('error' in existing) return reply(existing)
        if (findPlayer(existing, playerId)) return reply(buildLobbySnapshot(existing, playerId))
        if (banned(existing)) return reply({ error: 'kicked' })
        if (isPasswordProtected(existing)) {
            if (!passwordAttempt.take() || !guesses.take(socket.data.ip)) return reply({ error: 'rate_limited' })
            const access = await checkLobbyPassword(existing, password)
            if (!('error' in access) || access.error === 'password_required') guesses.refund(socket.data.ip)
            if ('error' in access) return reply(access)
            if (!socket.connected) return
            existing = games.get(lobbyId)
            if (!existing) return reply({ error: 'not_found' })
            if (banned(existing)) return reply({ error: 'kicked' })
        }
        if (!existing.settings.keepLobbyOpen && existing.phase !== 'lobby') return reply({ error: 'lobby_closed' })

        leaveOtherLobbies({ io, games, socketRooms, playerId, keepLobbyId: lobbyId })
        const res = joinGame({ games, lobbyId, player: { id: playerId, name: parsed.name, language, deviceId: socket.data.deviceId } })
        if ('error' in res) return reply(res)
        const { game, player } = res

        if (!['lobby', 'starting'].includes(game.phase)) {
            givePlayerHand({ games, lobbyId, playerId })
            socket.emit('room:player-cards-updated', { cards: player.white_cards })
        }

        enterRoom(lobbyId)
        socket.to(lobbyId).emit('room:player-joined', publicPlayer(player))
        reply(buildLobbySnapshot(game, playerId))

        const round = game.rounds?.[game.currentRound]
        selectionLockTimers.get(lobbyId)?.forEach((info, selectorId) => {
            if (!round?.playerSelectedCards?.some((entry) => entry.playerId === selectorId)) return
            socket.emit('board:player-card-selected', {
                playerId: selectorId,
                selectionLockDurationMs: info.durationMs,
                selectionLockExpiresAt: info.expiresAt,
                sync: true,
            })
        })
    })

    on('room:exists', ({ lobbyId }, reply) => {
        if (!isLobbyId(lobbyId)) return reply(INVALID)
        const game = lookupLobby(lobbyId)
        if ('error' in game) return reply(game)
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
        reply(buildLobbySnapshot(game, playerId))
    })

    on('room:leave', ({ lobbyId }, reply) => {
        if (!isLobbyId(lobbyId)) return reply(INVALID)
        if (!memberLobby(lobbyId)) return reply({ error: 'not_found' })
        removePlayerFromLobby({ io, games, socketRooms, lobbyId, playerId })
        reply({ ok: true })
    })

    on('room:kick', ({ lobbyId, playerId: targetId }, reply) => {
        if (!isLobbyId(lobbyId) || !isId(targetId)) return reply(INVALID)
        const game = games.get(lobbyId)
        if (!game) return reply({ error: 'not_found' })
        if (game.host !== playerId) return reply({ error: 'not_host' })
        if (targetId === game.host || !findPlayer(game, targetId)) return reply({ error: 'invalid_player' })

        banPlayer(game, targetId)
        removePlayerFromLobby({ io, games, socketRooms, lobbyId, playerId: targetId })
        io.to(targetId).emit('room:kicked', { lobbyId })
        reply({ ok: true })
    })

    on('room:settings-update', async ({ lobbyId, settings, password }, reply) => {
        if (!isLobbyId(lobbyId) || !isPlainObject(settings)) return reply(INVALID)
        const canEdit = () => {
            const game = games.get(lobbyId)
            if (!game) return { error: 'not_found' }
            if (game.host !== playerId) return { error: 'not_host' }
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
        if (game.host !== playerId) return reply({ error: 'not_host' })

        const ctx = { io, games, lobbyId, durationMs: durationMs ?? undefined }
        const res = phase === 'board' || phase === 'czar'
            ? (phase === 'board' ? devJumpToBoard(ctx) : devJumpToCzar(ctx))
            : setPhaseWithTimer({ ...ctx, phase, nextPhase })
        if (res && 'error' in res) return reply(res)
        reply(buildLobbySnapshot(game, playerId))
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
