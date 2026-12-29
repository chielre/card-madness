const envMs = (name: string, fallback: number) => {
    const value = Number(process.env[name])
    return process.env[name]?.trim() && Number.isFinite(value) && value >= 0 ? value : fallback
}

export const SESSION_TOKEN_MIN_LENGTH = 32
export const SESSION_TOKEN_MAX_LENGTH = 128

export const disconnectGraceMs = () => envMs("DISCONNECT_GRACE_MS", 30_000)
export const restoreGraceMs = () => envMs("RESTORE_GRACE_MS", 60_000)

export const STATE_SAVE_INTERVAL_MS = 2000
export const STATE_MAX_AGE_MS = 15 * 60_000
export const STATE_VERSION = 1
