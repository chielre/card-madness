import { defineStore } from 'pinia'
import type { Socket } from 'socket.io-client'
import { connectSocket, getSocket } from '@/ws/socket'
import { i18n } from '@/i18n'
import { syncServerClock } from '@/utils/serverClock'
import { findOutdatedPacks } from '@/utils/packVersions'
import type { DevFeatures, ServerRules } from '@/types/serverRules'

type Hello = {
    error?: string
    playerId?: string
    serverTime?: number
    lobbyId?: string | null
    packs?: Record<string, string>
    rules?: ServerRules
    dev?: DevFeatures
}

let connecting: Promise<void> | null = null
let boundSocket: Socket | null = null

export const useConnectionStore = defineStore('connection', {
    state: () => ({
        isConnecting: false,
        isConnected: false,
        isReconnecting: false,
        reconnectTick: 0,
        playerId: null as string | null,
        sessionLobbyId: null as string | null,
        outdatedPacks: [] as string[],
        rules: null as ServerRules | null,
        dev: null as DevFeatures | null,
        error: null as string | null,
    }),

    actions: {
        async connect() {
            if (this.isConnected && getSocket()?.connected) return
            if (connecting) return connecting

            this.isConnecting = true
            this.error = null

            connecting = (async () => {
                try {
                    const socket = await connectSocket()
                    this.bindLifecycle(socket)
                    await this.openSession(socket)
                } catch (e: unknown) {
                    this.error =
                        e instanceof Error ? e.message : i18n.global.t('error_no_connection')
                    this.dropSession()
                } finally {
                    this.isConnecting = false
                    connecting = null
                }
            })()

            return connecting
        },

        bindLifecycle(socket: Socket) {
            if (boundSocket === socket) return
            boundSocket = socket

            socket.on('disconnect', () => {
                this.isConnected = false
                if (socket.active) this.isReconnecting = true
                else this.dropSession()
            })
            socket.on('connect', async () => {
                await this.openSession(socket)
                if (this.isConnected) this.reconnectTick += 1
            })
            socket.on('connect_error', (err: Error) => {
                this.error = err.message
                if (!socket.active) this.dropSession()
            })
            socket.io.on('reconnect_failed', () => this.dropSession())
        },

        async openSession(socket: Socket) {
            const sentAt = Date.now()
            const hello: Hello = await socket.timeout(5000).emitWithAck('session:hello', {}).catch(() => ({}))
            if (!socket.connected) {
                if (!socket.active) this.dropSession()
                else this.isReconnecting = true
                return
            }

            if (typeof hello.serverTime === 'number') syncServerClock(hello.serverTime, sentAt, Date.now())
            this.playerId = hello.playerId ?? socket.id ?? null
            this.sessionLobbyId = hello.lobbyId ?? null
            this.outdatedPacks = findOutdatedPacks(hello.packs ?? {})
            this.rules = hello.rules ?? this.rules
            this.dev = hello.dev ?? null
            this.isConnected = true
            this.isReconnecting = false
            this.error = null
        },

        dropSession() {
            this.isConnected = false
            this.isReconnecting = false
            this.playerId = null
        },

        async ensureSocket() {
            if (!this.isConnected && !this.isReconnecting) {
                await this.connect()
            }

            const socket = getSocket()
            if (!socket) throw new Error(i18n.global.t('error_socket_unavailable'))
            return socket
        },

        async emitWithAck<T>(event: string, payload: unknown, timeoutMs = 5000): Promise<T> {
            const socket = await this.ensureSocket()
            return new Promise((resolve, reject) => {
                socket.timeout(timeoutMs).emit(event, payload, (err: Error | null, response: T) => {
                    if (err) return reject(err)
                    resolve(response)
                })
            })
        },

        async emit(event: string, payload: unknown) {
            const socket = await this.ensureSocket()
            socket.emit(event, payload)
        },

        getSocketSafe() {
            return getSocket()
        },
    },
})
