import { leaveGame } from './gameService.js'
import { completeCzarPick, returnToLobbyFromStarting, startNextTurn, tryStartCzarIfReady } from './phaseFlowService.js'
import { abortGameToLobby } from './phaseService.js'
import { stopBotLoop } from './botService.js'
import { trackLeave } from './socketRoomService.js'
import { clearLobbyTimers } from '../utils/timers.js'
import { clearSelectionLockTimer } from '../utils/selectionLockTimers.js'
import { emitPlayerLeft } from '../io/emitters.js'
import type { Games } from '../types/Room.js'

export const removePlayerFromLobby = ({ io, games, socketRooms, lobbyId, playerId }: {
    io: any, games: Games, socketRooms: Map<string, Set<string>>, lobbyId: string, playerId: string
}) => {
    const res = leaveGame({ games, lobbyId, playerId })
    if ('error' in res) return res

    clearSelectionLockTimer({ lobbyId, playerId })
    trackLeave(socketRooms, playerId, lobbyId)
    io.sockets.sockets.get(playerId)?.leave(lobbyId)

    if (res.deleted) {
        clearLobbyTimers(lobbyId)
        stopBotLoop(lobbyId)
        return res
    }

    const { game } = res
    emitPlayerLeft(io, game, playerId)
    if (res.hostChangedTo) io.to(lobbyId).emit('room:host-changed', { hostId: res.hostChangedTo })

    if (game.players.length < 2) {
        if (game.phase === 'starting') returnToLobbyFromStarting({ io, games, lobbyId })
        else if (game.phase !== 'lobby') abortGameToLobby({ games, io, lobbyId })
        return res
    }

    if (game.phase === 'board') {
        tryStartCzarIfReady({ io, games, lobbyId })
    } else if (res.wasCzar && game.phase === 'czar') {
        completeCzarPick({ io, games, lobbyId, auto: true })
    } else if (res.wasCzar && game.phase === 'czar-result') {
        startNextTurn({ io, games, lobbyId })
    }
    return res
}

export const leaveOtherLobbies = ({ io, games, socketRooms, socketId, keepLobbyId = null }: {
    io: any, games: Games, socketRooms: Map<string, Set<string>>, socketId: string, keepLobbyId?: string | null
}) => {
    for (const lobbyId of [...(socketRooms.get(socketId) ?? [])]) {
        if (lobbyId !== keepLobbyId) removePlayerFromLobby({ io, games, socketRooms, lobbyId, playerId: socketId })
    }
}

export const closeLobby = ({ io, games, socketRooms, lobbyId }: {
    io: any, games: Games, socketRooms: Map<string, Set<string>>, lobbyId: string
}) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    io.to(lobbyId).emit('room:closed', { lobbyId })
    for (const player of game.players) {
        trackLeave(socketRooms, player.id, lobbyId)
        io.sockets.sockets.get(player.id)?.leave(lobbyId)
    }
    games.delete(lobbyId)
    clearLobbyTimers(lobbyId)
    stopBotLoop(lobbyId)
    return { ok: true }
}
