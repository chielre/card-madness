import { registerRoomHandlers } from './room.handlers.js'
import { registerPlayerHandlers } from './player.handlers.js'
import { registerPacksHandlers } from './packs.handlers.js'
import { registerRoundHandlers } from './round.handlers.js'
import { registerDevHandlers } from './dev.handlers.js'
import { createSocketOn, type SocketOn } from './safeHandler.js'
import { leaveOtherLobbies } from '../services/lobbyService.js'
import { safe } from '../utils/safe.js'
import type { Games } from '../types/Room.js'

export type HandlerCtx = {
    io: any
    socket: any
    on: SocketOn
    games: Games
    socketRooms: Map<string, Set<string>>
}

export const registerHandlers = ({ io, socket, games, socketRooms }: Omit<HandlerCtx, 'on'>) => {
    const ctx: HandlerCtx = { io, socket, on: createSocketOn(socket), games, socketRooms }
    registerRoomHandlers(ctx)
    registerPlayerHandlers(ctx)
    registerPacksHandlers(ctx)
    registerRoundHandlers(ctx)
    registerDevHandlers(ctx)

    socket.on('disconnect', safe('disconnect', () => {
        leaveOtherLobbies({ io, games, socketRooms, socketId: socket.id })
    }))
}
