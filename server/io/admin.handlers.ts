import { ADMIN_NAMESPACE } from '../config/admin.js'
import { createGame } from '../services/gameService.js'
import { closeLobby, removePlayerFromLobby } from '../services/lobbyService.js'
import { hashLobbyPassword } from '../services/lobbyAccessService.js'
import { clearCardsCache } from '../utils/cards.js'
import { clearPacksCache } from '../utils/packs.js'
import { safeEqual } from '../utils/secrets.js'
import { adminLobbyView } from './emitters.js'
import { createSocketOn } from './safeHandler.js'
import { INVALID, isId, isLobbyId, isPlainObject } from './validate.js'
import type { Games } from '../types/Room.js'

type AdminCtx = {
    io: any
    games: Games
    socketRooms: Map<string, Set<string>>
    token: string | null
    restart: () => number
}

const memoryStats = () => {
    const { rss, heapTotal, heapUsed, external, arrayBuffers } = process.memoryUsage()
    return { rss, heapTotal, heapUsed, external, arrayBuffers }
}

const clientAddress = (socket) => {
    const forwarded = socket.handshake.headers?.['x-forwarded-for']
    return (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) || socket.handshake.address || null
}

export const registerAdminNamespace = ({ io, games, socketRooms, token, restart }: AdminCtx) => {
    const admin = io.of(ADMIN_NAMESPACE)

    admin.use((socket, next) => {
        const given = socket.handshake.auth?.token
        if (token && typeof given === 'string' && safeEqual(given, token)) return next()
        next(new Error('unauthorized'))
    })

    const overview = () => ({
        lobbies: [...games.values()].map(adminLobbyView),
        sockets: [...io.of('/').sockets.values()].map((socket) => ({
            id: socket.id,
            lobbies: [...(socketRooms.get(socket.id) ?? [])],
            connectedAt: socket.handshake.issued,
            transport: socket.conn?.transport?.name ?? null,
            address: clientAddress(socket),
        })),
        stats: {
            startedAt: Date.now() - Math.round(process.uptime() * 1000),
            uptimeS: Math.round(process.uptime()),
            node: process.version,
            pid: process.pid,
            memory: memoryStats(),
            lobbyCount: games.size,
            socketCount: io.of('/').sockets.size,
            gcAvailable: typeof globalThis.gc === 'function',
        },
    })

    admin.on('connection', (socket) => {
        const on = createSocketOn(socket)

        on('admin:overview', (_payload, reply) => reply(overview()))

        on('admin:lobby-create', async ({ settings, password }, reply) => {
            if (settings !== undefined && !isPlainObject(settings)) return reply(INVALID)
            const hashed = await hashLobbyPassword(password)
            if ('error' in hashed) return reply(hashed)
            const res = createGame({ games, settings, passwordHash: hashed.passwordHash })
            if ('error' in res) return reply(res)
            reply({ ok: true, lobby: adminLobbyView(res.game) })
        })

        on('admin:lobby-close', ({ lobbyId }, reply) => {
            if (!isLobbyId(lobbyId)) return reply(INVALID)
            reply(closeLobby({ io, games, socketRooms, lobbyId }))
        })

        on('admin:player-kick', ({ lobbyId, playerId }, reply) => {
            if (!isLobbyId(lobbyId) || !isId(playerId)) return reply(INVALID)
            const res = removePlayerFromLobby({ io, games, socketRooms, lobbyId, playerId })
            if ('error' in res) return reply(res)
            io.to(playerId).emit('room:kicked', { lobbyId })
            reply({ ok: true })
        })

        on('admin:cache-clear', (_payload, reply) => {
            clearPacksCache()
            clearCardsCache()
            reply({ ok: true })
        })

        on('admin:gc', (_payload, reply) => {
            if (typeof globalThis.gc !== 'function') return reply({ error: 'gc_unavailable' })
            const before = memoryStats()
            globalThis.gc()
            reply({ ok: true, before, after: memoryStats() })
        })

        on('admin:restart', (_payload, reply) => {
            reply({ ok: true, exitCode: restart() })
        })
    })
}
