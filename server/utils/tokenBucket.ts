type Rate = { perSecond: number, burst: number }

export const createTokenBucket = ({ perSecond, burst }: Rate) => {
    let tokens = burst
    let last = Date.now()
    const refill = () => {
        const now = Date.now()
        tokens = Math.min(burst, tokens + ((now - last) * perSecond) / 1000)
        last = now
        return tokens
    }
    return {
        take: () => {
            if (refill() < 1) return false
            tokens -= 1
            return true
        },
        refund: () => { tokens = Math.min(burst, tokens + 1) },
        isFull: () => refill() >= burst,
    }
}

const SWEEP_SIZE = 10_000

export const createKeyedBuckets = (rate: Rate) => {
    const buckets = new Map<string, ReturnType<typeof createTokenBucket>>()
    return {
        take: (key: string | null) => {
            if (!key) return true
            if (!buckets.has(key)) {
                if (buckets.size >= SWEEP_SIZE) buckets.forEach((bucket, k) => { if (bucket.isFull()) buckets.delete(k) })
                buckets.set(key, createTokenBucket(rate))
            }
            return buckets.get(key).take()
        },
        refund: (key: string | null) => { if (key) buckets.get(key)?.refund() },
    }
}
