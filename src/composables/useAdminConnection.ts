import { onBeforeUnmount, ref } from 'vue'
import { io, type Socket } from 'socket.io-client'
import type { LobbyVisibility } from '@/types/lobbySettings'

const TOKEN_KEY = 'cm_admin_token'
const POLL_MS = 3000
const ACK_TIMEOUT_MS = 5000

export type AdminLobby = {
    lobbyId: string
    phase: string
    visibility: LobbyVisibility
    maxPlayers: number
    host: string | null
    createdAt: number
    packs: string[]
    players: { id: string; name: string; isBot: boolean; points: number }[]
}

export type AdminSocket = {
    id: string
    lobbies: string[]
    connectedAt: number
    transport: string | null
    address: string | null
}

export type MemoryStats = { rss: number; heapTotal: number; heapUsed: number; external: number; arrayBuffers: number }

export type AdminOverview = {
    lobbies: AdminLobby[]
    sockets: AdminSocket[]
    stats: {
        startedAt: number
        uptimeS: number
        node: string
        pid: number
        memory: MemoryStats
        lobbyCount: number
        socketCount: number
        gcAvailable: boolean
    }
}

export type AdminStatus = 'idle' | 'connecting' | 'connected' | 'refused' | 'offline'
type AdminAck = { ok?: boolean; error?: string; [key: string]: unknown }

const readToken = () => {
    try {
        return localStorage.getItem(TOKEN_KEY) ?? ''
    } catch {
        return ''
    }
}

export function useAdminConnection() {
    const token = ref(readToken())
    const status = ref<AdminStatus>('idle')
    const overview = ref<AdminOverview | null>(null)
    let socket: Socket | null = null
    let pollTimer: ReturnType<typeof setInterval> | null = null

    const emitAck = async <T = AdminAck>(event: string, payload: Record<string, unknown> = {}): Promise<T> => {
        if (!socket?.connected) return { error: 'not_connected' } as T
        return socket.timeout(ACK_TIMEOUT_MS).emitWithAck(event, payload)
    }

    const refresh = async () => {
        const res = await emitAck<AdminOverview & { error?: string }>('admin:overview').catch(() => null)
        if (res && !res.error) overview.value = res
    }

    const stopPolling = () => {
        if (pollTimer) clearInterval(pollTimer)
        pollTimer = null
    }

    const disconnect = () => {
        stopPolling()
        socket?.removeAllListeners()
        socket?.close()
        socket = null
        overview.value = null
        status.value = 'idle'
    }

    const connect = (value = token.value) => {
        disconnect()
        if (!value) return
        token.value = value
        status.value = 'connecting'
        const url = import.meta.env.VITE_WS_SERVER_URL ?? 'http://localhost:3001'
        const s = io(`${url}/admin`, { auth: { token: value }, transports: ['websocket'], reconnectionAttempts: 10 })
        socket = s

        s.on('connect', () => {
            status.value = 'connected'
            localStorage.setItem(TOKEN_KEY, value)
            void refresh()
            stopPolling()
            pollTimer = setInterval(refresh, POLL_MS)
        })
        s.on('disconnect', () => {
            status.value = 'offline'
            stopPolling()
        })
        s.on('connect_error', (err: Error) => {
            if (err.message !== 'unauthorized') {
                status.value = 'offline'
                return
            }
            status.value = 'refused'
            s.close()
        })
    }

    const forgetToken = () => {
        localStorage.removeItem(TOKEN_KEY)
        token.value = ''
        disconnect()
    }

    const withRefresh = async (request: Promise<AdminAck>) => {
        const res = await request.catch(() => ({ error: 'timeout' }))
        void refresh()
        return res
    }

    const createLobby = (settings: { visibility: LobbyVisibility; maxPlayers: number }, password?: string) =>
        withRefresh(emitAck('admin:lobby-create', { settings, ...(password ? { password } : {}) }))
    const closeLobby = (lobbyId: string) => withRefresh(emitAck('admin:lobby-close', { lobbyId }))
    const kickPlayer = (lobbyId: string, playerId: string) => withRefresh(emitAck('admin:player-kick', { lobbyId, playerId }))
    const clearCaches = () => withRefresh(emitAck('admin:cache-clear'))
    const freeMemory = () => withRefresh(emitAck('admin:gc'))
    const restart = () => withRefresh(emitAck('admin:restart'))

    onBeforeUnmount(disconnect)

    return { token, status, overview, connect, forgetToken, refresh, createLobby, closeLobby, kickPlayer, clearCaches, freeMemory, restart }
}
