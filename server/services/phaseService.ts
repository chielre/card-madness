import { resetGameForLobby, setPhase } from './gameService.js'
import { clearLobbyTimers, roundTimer } from '../utils/timers.js'
import { emitHands, emitPlayersUpdated } from '../io/emitters.js'
import { resetBotState } from './botService.js'
import type { Games, Phase } from '../types/Room.js'

type Ctx = { games: Games, io: any, lobbyId: string }

export const transitionPhase = ({ games, io, lobbyId, to }: Ctx & { to: Phase }) => {
    const res = setPhase({ games, lobbyId, to })
    if ('error' in res) return res

    io.to(lobbyId).emit('room:phase-changed', { phase: res.game.phase })
    if (res.game.phase !== 'board') roundTimer.clear(lobbyId)
    if (res.game.phase === 'lobby') enterLobby({ games, io, lobbyId })
    return res
}

export const abortGameToLobby = ({ games, io, lobbyId }: Ctx) => {
    const game = games.get(lobbyId)
    if (!game || game.phase === 'lobby') return
    game.phase = 'lobby'
    io.to(lobbyId).emit('room:phase-changed', { phase: 'lobby' })
    enterLobby({ games, io, lobbyId })
}

const enterLobby = ({ games, io, lobbyId }: Ctx) => {
    clearLobbyTimers(lobbyId)
    resetBotState(lobbyId)
    const res = resetGameForLobby({ games, lobbyId })
    if ('error' in res) return
    emitPlayersUpdated(io, res.game)
    io.to(lobbyId).emit('packs:updated', { packs: res.game.selectedPacks })
    io.to(lobbyId).emit('board:round-updated', { currentRound: null, roundNumber: null, gameRound: null })
    emitHands(io, res.game)
}
