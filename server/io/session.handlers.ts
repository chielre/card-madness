import { getPackVersions } from '../utils/packVersions.js'
import type { HandlerCtx } from './registerHandlers.js'

export const registerSessionHandlers = ({ on, playerId, socketRooms }: HandlerCtx) => {
    on('session:hello', (_payload, reply) => {
        reply({
            ok: true,
            playerId,
            serverTime: Date.now(),
            lobbyId: [...(socketRooms.get(playerId) ?? [])][0] ?? null,
            packs: getPackVersions(),
        })
    })
}
