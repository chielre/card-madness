import { defineStore } from 'pinia'
import { connectSocket, getSocket } from '@/ws/socket'
import { i18n } from '@/i18n'

let connecting: Promise<void> | null = null

export const useConnectionStore = defineStore('connection', {
    state: () => ({
        isConnecting: false,
        isConnected: false,
        socketId: null as string | null,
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

                    this.isConnected = true
                    this.socketId = socket.id ?? null
                    this.error = null

                    socket.on('disconnect', () => {
                        this.isConnected = false
                        this.socketId = null
                    })

                    socket.on('connect', () => {
                        this.isConnected = true
                        this.socketId = socket.id ?? null
                        this.error = null
                    })

                    socket.on('connect_error', (err: Error) => {
                        this.error = err.message
                        this.isConnected = false
                        this.socketId = null
                    })
                } catch (e: unknown) {
                    this.error =
                        e instanceof Error ? e.message : i18n.global.t('error_no_connection')
                    this.isConnected = false
                    this.socketId = null
                } finally {
                    this.isConnecting = false
                    connecting = null
                }
            })()

            return connecting
        },

        async ensureSocket() {
            if (!this.isConnected) {
                await this.connect()
            }

            const socket = getSocket()
            if (!socket) throw new Error(i18n.global.t('error_socket_unavailable'))

            this.socketId = socket.id ?? this.socketId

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
