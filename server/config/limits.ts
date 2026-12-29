export const MAX_LOBBIES = 2000
export const LOBBY_CODE_ATTEMPTS = 100

export const RATE_LIMITS = {
    guess: { perSecond: 0.2, burst: 20 },
    default: { perSecond: 20, burst: 40 },
    cursor: { perSecond: 60, burst: 60 },
    password: { perSecond: 1, burst: 5 },
} as const

export const PHASE_SET_DURATION_MIN_MS = 1000
export const PHASE_SET_DURATION_MAX_MS = 600_000

export const LOBBY_LIST_MAX_ENTRIES = 100
