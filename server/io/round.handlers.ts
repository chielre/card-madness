import { recordCzarRatingVote } from '../services/gameService.js'
import { advanceTurn, completeCzarPick } from '../services/phaseFlowService.js'
import { resolveCzarRatingAndBroadcast } from '../services/czarRatingService.js'
import { INVALID, isId, isLobbyId, isPlainObject, isVote } from './validate.js'
import type { HandlerCtx } from './registerHandlers.js'

export const registerRoundHandlers = ({ io, socket, on, games }: HandlerCtx) => {
    on('round:next', ({ lobbyId }, reply) => {
        if (!isLobbyId(lobbyId)) return reply(INVALID)
        reply(advanceTurn({ io, games, lobbyId, playerId: socket.id }))
    })

    on('czar:card-selected', ({ lobbyId, entry }, reply) => {
        if (!isLobbyId(lobbyId) || !isPlainObject(entry) || !isId(entry.playerId)) return reply(INVALID)
        reply(completeCzarPick({ io, games, lobbyId, playerId: socket.id, entry: { playerId: entry.playerId } }))
    })

    on('czar:rating-vote', ({ lobbyId, vote }, reply) => {
        if (!isLobbyId(lobbyId) || !isVote(vote)) return reply(INVALID)
        const res = recordCzarRatingVote({ games, lobbyId, playerId: socket.id, vote })
        if ('error' in res) return reply(res)

        io.to(lobbyId).emit('czar:rating-voted', { playerId: socket.id, vote, up: res.up, down: res.down })
        if (res.allVoted) resolveCzarRatingAndBroadcast({ io, games, lobbyId })
        reply({ ok: true })
    })
}
