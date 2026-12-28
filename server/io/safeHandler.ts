import { RATE_LIMITS } from '../config/limits.js'

export type Ack = (response: unknown) => void
export type Handler = (payload: Record<string, any>, reply: Ack) => unknown

export const createTokenBucket = ({ perSecond, burst }: { perSecond: number, burst: number }) => {
    let tokens = burst
    let last = Date.now()
    return () => {
        const now = Date.now()
        tokens = Math.min(burst, tokens + ((now - last) * perSecond) / 1000)
        last = now
        if (tokens < 1) return false
        tokens -= 1
        return true
    }
}

export const createSocketOn = (socket) => {
    const buckets = {
        default: createTokenBucket(RATE_LIMITS.default),
        cursor: createTokenBucket(RATE_LIMITS.cursor),
    }

    return (event: string, handler: Handler, { bucket = 'default', silent = false }: { bucket?: keyof typeof buckets, silent?: boolean } = {}) => {
        socket.on(event, async (...args: unknown[]) => {
            const last = args[args.length - 1]
            const ack = typeof last === 'function' ? last as Ack : null
            const reply: Ack = (response) => { ack?.(response) }
            const raw = args[0]
            const payload = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, any> : {}

            if (!buckets[bucket]()) {
                if (!silent) reply({ error: 'rate_limited' })
                return
            }
            try {
                await handler(payload, reply)
            } catch (err) {
                console.error(`[${event}]`, err)
                reply({ error: 'internal_error' })
            }
        })
    }
}

export type SocketOn = ReturnType<typeof createSocketOn>
