import { registerRoomHandlers } from './room.handlers.js'
import { registerPlayerHandlers } from './player.handlers.js'
import { registerPacksHandlers } from './packs.handlers.js'
import { registerRoundHandlers } from './round.handlers.js'
import { registerDevHandlers } from './dev.handlers.js'
import { createSocketOn, type SocketOn } from './safeHandler.js'
import { registerSessionHandlers } from './session.handlers.js'
import { closeSession, openSession } from '../services/sessionService.js'
import { safe } from '../utils/safe.js'
import type { Games } from '../types/Room.js'

export type HandlerCtx = {
    io: any
    socket: any
    playerId: string
    on: SocketOn
    games: Games
    socketRooms: Map<string, Set<string>>
}

export const registerHandlers = ({ io, socket, games, socketRooms }: Omit<HandlerCtx, 'on' | 'playerId'>) => {
    const ctx: HandlerCtx = { io, socket, playerId: socket.data.playerId, on: createSocketOn(socket), games, socketRooms }
    registerSessionHandlers(ctx)
    registerRoomHandlers(ctx)
    registerPlayerHandlers(ctx)
    registerPacksHandlers(ctx)
    registerRoundHandlers(ctx)
    registerDevHandlers(ctx)

    socket.on('disconnect', safe('disconnect', () => {
        closeSession({ io, socket, games, socketRooms })
    }))
    openSession({ io, socket, socketRooms })
}
