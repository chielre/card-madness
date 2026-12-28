import { getCurrentRound, isJoinable } from '../services/gameService.js'
import { phaseTimers, roundTimers } from '../state/store.js'
import { LOCK_BOOST_COOLDOWN_MS } from '../config/player.js'
import { POINTS_CARD_SWAP_COST, POINTS_CZAR_PICKED, POINTS_CZAR_RATING_BONUS, POINTS_CZAR_SELECT } from '../config/points.js'
import type { Room, RoundState } from '../types/Room.js'
import type { RoomPlayer } from '../types/Player.js'

export const publicPlayer = (p: RoomPlayer) => ({
    id: p.id,
    name: p.name,
    ready: p.ready,
    language: p.language,
    points: p.points,
    pointsLost: p.pointsLost,
    pointsLostThisRound: p.pointsLostThisRound,
    eligibleFromRound: p.eligibleFromRound,
    isBot: !!p.isBot,
    handSize: p.white_cards?.length ?? 0,
})

export const publicPlayers = (game: Room, viewerId: string | null = null) =>
    (game?.players ?? []).map((p) => p.id === viewerId
        ? { ...publicPlayer(p), white_cards: p.white_cards ?? [] }
        : publicPlayer(p))

export const publicRound = (round: RoundState | null, phase: string, viewerId: string | null = null) => {
    if (!round) return null
    const { czarRating, ...rest } = round
    const playerSelectedCards = (round.playerSelectedCards ?? []).map((entry) => {
        const base = { playerId: entry.playerId, locked: !!entry.locked, cardCount: entry.cards?.length ?? 0 }
        return phase === 'board' && entry.playerId !== viewerId ? base : { ...base, cards: entry.cards }
    })
    const view: Record<string, unknown> = { ...rest, playerSelectedCards }
    if (czarRating) {
        const { votes, ...counts } = czarRating
        view.czarRating = counts
    }
    return view
}

const emitToEachPlayer = (io, game: Room, event: string, build: (viewerId: string) => unknown) => {
    game?.players?.forEach((p) => {
        if (!p.isBot) io.to(p.id).emit(event, build(p.id))
    })
}

export const emitPlayersUpdated = (io, game: Room) =>
    emitToEachPlayer(io, game, 'room:players-changed', (viewerId) => ({ players: publicPlayers(game, viewerId) }))

export const emitPlayerLeft = (io, game: Room, playerId: string) =>
    emitToEachPlayer(io, game, 'room:player-left', (viewerId) => ({ id: playerId, players: publicPlayers(game, viewerId) }))

export const emitHands = (io, game: Room, playerIds: string[] | null = null) => {
    game?.players?.forEach((p) => {
        if (p.isBot || (playerIds && !playerIds.includes(p.id))) return
        io.to(p.id).emit('room:player-cards-updated', { cards: p.white_cards ?? [] })
    })
}

export const emitRoundUpdated = (io, game: Room) => {
    io.to(game.lobbyId).emit('board:round-updated', {
        currentRound: publicRound(getCurrentRound(game), game.phase),
        roundNumber: game.currentRound,
        gameRound: game.gameRound,
    })
}

export const POINTS_CONFIG = {
    czarPicked: POINTS_CZAR_PICKED,
    czarSelect: POINTS_CZAR_SELECT,
    cardSwapCost: POINTS_CARD_SWAP_COST,
    czarRatingBonus: POINTS_CZAR_RATING_BONUS,
}

export const buildLobbySnapshot = (game: Room, viewerId: string) => {
    const phaseTimerState = phaseTimers.get(game.lobbyId)
    const roundTimerState = roundTimers.get(game.lobbyId)
    const myCards = game.players.find((p) => p.id === viewerId)?.white_cards ?? []
    return {
        lobbyId: game.lobbyId,
        phase: game.phase,
        host: game.host,
        players: publicPlayers(game, viewerId),
        selectedPacks: game.selectedPacks ?? [],
        settings: game.settings,
        config: {
            lockBoostCooldownMs: LOCK_BOOST_COOLDOWN_MS,
            points: POINTS_CONFIG,
        },
        currentRound: publicRound(getCurrentRound(game), game.phase, viewerId),
        currentRoundNumber: Number(game.currentRound) || 0,
        gameRound: Number(game.gameRound) || 0,
        phaseTimerPhase: phaseTimerState?.phase ?? '',
        phaseTimerDurationMs: phaseTimerState?.durationMs ?? 0,
        phaseTimerExpiresAt: phaseTimerState?.expiresAt ?? 0,
        roundTimerDurationMs: roundTimerState?.durationMs ?? 0,
        roundTimerExpiresAt: roundTimerState?.expiresAt ?? 0,
        myCards,
        hand: myCards,
    }
}

export const lobbyListEntry = (game: Room) => ({
    lobbyId: game.lobbyId,
    visibility: game.settings.visibility,
    phase: game.phase,
    started: game.phase !== 'lobby',
    joinable: isJoinable(game),
    playerCount: game.players.length,
    maxPlayers: game.settings.maxPlayers,
    packs: game.selectedPacks ?? [],
    language: game.language,
})

export const adminLobbyView = (game: Room) => ({
    lobbyId: game.lobbyId,
    phase: game.phase,
    visibility: game.settings.visibility,
    maxPlayers: game.settings.maxPlayers,
    host: game.host,
    createdAt: game.createdAt,
    packs: game.selectedPacks ?? [],
    players: game.players.map((p) => ({ id: p.id, name: p.name, isBot: !!p.isBot, points: p.points })),
})
