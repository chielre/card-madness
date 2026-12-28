import { getCzarId, setPlayerLanguage, setReady, swapPlayerCard, unselectPlayerCard } from '../services/gameService.js'
import { boostSelectionLock, handleStartIntroFlow, submitSelection } from '../services/phaseFlowService.js'
import { clearSelectionLockTimer } from '../utils/selectionLockTimers.js'
import { LOCK_BOOST_COOLDOWN_MS } from '../config/player.js'
import { emitPlayersUpdated } from './emitters.js'
import { INVALID, isCardRef, isCardSet, isFiniteNumber, isId, isLobbyId } from './validate.js'
import type { HandlerCtx } from './registerHandlers.js'

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

export const registerPlayerHandlers = ({ io, socket, on, games }: HandlerCtx) => {
    const lastBoostAt = new Map<string, number>()

    on('player:ready', ({ lobbyId, ready }, reply) => {
        if (!isLobbyId(lobbyId)) return reply(INVALID)
        const game = games.get(lobbyId)
        if (!game) return reply({ error: 'not_found' })
        if (game.phase !== 'lobby' && game.phase !== 'starting') return reply({ error: 'invalid_phase' })

        const res = setReady({ games, lobbyId, playerId: socket.id, ready: !!ready })
        if ('error' in res) return reply(res)
        emitPlayersUpdated(io, res.game)
        handleStartIntroFlow({ io, games, lobbyId })
        reply({ ok: true })
    })

    on('player:language', ({ lobbyId, language }, reply) => {
        if (!isLobbyId(lobbyId)) return reply(INVALID)
        const res = setPlayerLanguage({ games, lobbyId, playerId: socket.id, language })
        if ('error' in res) return reply(res)
        emitPlayersUpdated(io, res.game)
        reply({ ok: true })
    })

    on('player:card-selected', ({ lobbyId, cards }, reply) => {
        if (!isLobbyId(lobbyId) || !isCardSet(cards)) return reply(INVALID)
        const lockMs = games.get(lobbyId)?.settings.selectionLockTimeMs
        const res = submitSelection({ io, games, lobbyId, playerId: socket.id, cards, lockMs })
        if ('error' in res) return reply(res)
        reply({ ok: true })
    })

    on('player:card-unselected', ({ lobbyId }, reply) => {
        if (!isLobbyId(lobbyId)) return reply(INVALID)
        const res = unselectPlayerCard({ games, lobbyId, playerId: socket.id })
        if ('error' in res) return reply(res)
        clearSelectionLockTimer({ lobbyId, playerId: socket.id })
        io.to(lobbyId).emit('board:player-card-unselected', { playerId: socket.id })
        reply({ ok: true })
    })

    on('player:card-swap', ({ lobbyId, card }, reply) => {
        if (!isLobbyId(lobbyId) || !isCardRef(card)) return reply(INVALID)
        const res = swapPlayerCard({ games, lobbyId, playerId: socket.id, card })
        if ('error' in res) return reply(res)

        socket.emit('room:player-cards-updated', { cards: res.player.white_cards })
        emitPlayersUpdated(io, res.game)
        io.to(lobbyId).emit('player:card-swapped', { playerId: socket.id })
        reply({ ok: true })
    })

    on('player:card-lock-boost', ({ lobbyId, playerId }, reply) => {
        if (!isLobbyId(lobbyId) || !isId(playerId)) return reply(INVALID)
        const now = Date.now()
        if (now - (lastBoostAt.get(playerId) ?? 0) < LOCK_BOOST_COOLDOWN_MS) return reply({ error: 'cooldown' })
        lastBoostAt.set(playerId, now)
        reply(boostSelectionLock({ io, games, lobbyId, boosterId: socket.id, playerId }))
    })

    on('czar:cursor-update', ({ lobbyId, x, y, visible }, reply) => {
        if (!isLobbyId(lobbyId) || !isFiniteNumber(x) || !isFiniteNumber(y)) return reply(INVALID)
        const game = games.get(lobbyId)
        if (game?.phase !== 'czar') return reply({ error: 'invalid_phase' })
        if (getCzarId(game) !== socket.id) return reply({ error: 'not_czar' })

        io.to(lobbyId).emit('czar:cursor-update', {
            playerId: socket.id,
            x: clamp01(x),
            y: clamp01(y),
            visible: visible !== false,
        })
        reply({ ok: true })
    }, { bucket: 'cursor', silent: true })
}
