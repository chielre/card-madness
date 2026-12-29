import { envFlag } from './env.js'

const LOOPBACK = /^(::1|(::ffff:)?127\.\d+\.\d+\.\d+)$/
let warned = false

// null = unknown: behind an untrusted proxy every player shares one address, so per-IP limits must not apply.
export const clientIp = (socket): string | null => {
    const address = socket.handshake.address ?? ''
    const forwarded = socket.handshake.headers?.['x-forwarded-for']
    if (typeof forwarded === 'string' && envFlag('TRUST_PROXY')) return forwarded.split(',').at(-1).trim() || null
    if (!LOOPBACK.test(address)) return address || null
    if (forwarded && !warned) {
        warned = true
        console.warn('[proxy] X-Forwarded-For received from a local proxy: set TRUST_PROXY=1 to enable per-IP guess limits')
    }
    return null
}
