import { updatePacks } from '../services/gameService.js'
import { INVALID, isLobbyId, isPackList } from './validate.js'
import type { HandlerCtx } from './registerHandlers.js'

export const registerPacksHandlers = ({ io, playerId, on, games }: HandlerCtx) => {
    on('packs:update', ({ lobbyId, packs }, reply) => {
        if (!isLobbyId(lobbyId) || !isPackList(packs)) return reply(INVALID)
        const game = games.get(lobbyId)
        if (!game) return reply({ error: 'not_found' })
        if (game.host !== playerId) return reply({ error: 'not_host' })
        if (game.phase !== 'lobby') return reply({ error: 'invalid_phase' })

        const res = updatePacks({ games, lobbyId, packs })
        if ('error' in res) return reply(res)
        io.to(lobbyId).emit('packs:updated', { packs: res.game.selectedPacks })
        reply({ ok: true, packs: res.game.selectedPacks })
    })
}
