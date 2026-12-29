import { createHash } from 'node:crypto'
import { leaveOtherLobbies } from './lobbyService.js'
import { clientIp } from '../utils/clientIp.js'
import { safe } from '../utils/safe.js'
import { SESSION_TOKEN_MAX_LENGTH, SESSION_TOKEN_MIN_LENGTH, disconnectGraceMs } from '../config/session.js'
import type { Games } from '../types/Room.js'

type Ctx = { io: any, games: Games, socketRooms: Map<string, Set<string>> }

const removalTimers = new Map<string, ReturnType<typeof setTimeout>>()

const isToken = (value: unknown): value is string =>
    typeof value === 'string' && value.length >= SESSION_TOKEN_MIN_LENGTH && value.length <= SESSION_TOKEN_MAX_LENGTH

const publicIdOf = (prefix: string, token: string) =>
    `${prefix}_${createHash('sha256').update(`${prefix}:${token}`).digest('base64url').slice(0, 22)}`

export const identifySocket = (socket, next: () => void) => {
    const { token, device } = socket.handshake.auth ?? {}
    socket.data.resumable = isToken(token)
    socket.data.playerId = isToken(token) ? publicIdOf('p', token) : socket.id
    socket.data.deviceId = isToken(device) ? publicIdOf('d', device) : undefined
    socket.data.ip = clientIp(socket)
    next()
}

const cancelRemoval = (playerId: string) => {
    clearTimeout(removalTimers.get(playerId))
    removalTimers.delete(playerId)
}

export const cancelAllRemovals = () => [...removalTimers.keys()].forEach(cancelRemoval)

export const scheduleRemoval = ({ io, games, socketRooms, playerId, delayMs }: Ctx & { playerId: string, delayMs: number }) => {
    cancelRemoval(playerId)
    removalTimers.set(playerId, setTimeout(safe('session-expired', () => {
        removalTimers.delete(playerId)
        leaveOtherLobbies({ io, games, socketRooms, playerId })
    }), delayMs))
}

export const openSession = ({ io, socket, socketRooms }: { io: any, socket: any, socketRooms: Map<string, Set<string>> }) => {
    const { playerId, resumable } = socket.data
    if (!resumable) return
    io.in(playerId).disconnectSockets(true)
    socket.join(playerId)
    cancelRemoval(playerId)
    socketRooms.get(playerId)?.forEach((lobbyId) => socket.join(lobbyId))
}

export const closeSession = ({ io, socket, games, socketRooms }: Ctx & { socket: any }) => {
    const { playerId, resumable } = socket.data
    if (!resumable) return leaveOtherLobbies({ io, games, socketRooms, playerId })
    if (io.sockets.adapter.rooms.get(playerId)?.size || !socketRooms.has(playerId)) return
    scheduleRemoval({ io, games, socketRooms, playerId, delayMs: disconnectGraceMs() })
}
