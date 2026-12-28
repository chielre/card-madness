export const formatBytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

export const formatDuration = (totalSeconds: number) => {
    const s = Math.max(0, Math.floor(totalSeconds))
    const days = Math.floor(s / 86_400)
    const hours = Math.floor((s % 86_400) / 3600)
    const minutes = Math.floor((s % 3600) / 60)
    const seconds = s % 60
    return [days && `${days}d`, (days || hours) && `${hours}h`, `${minutes}m`, `${seconds}s`].filter(Boolean).join(' ')
}

export const formatTime = (timestamp: number) => new Date(timestamp).toLocaleString()
