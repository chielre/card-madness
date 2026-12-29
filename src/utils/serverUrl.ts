export const SERVER_URL = import.meta.env.VITE_WS_SERVER_URL ?? 'http://localhost:3001'

export const serverFileUrl = (path: string) => {
    const base = SERVER_URL.includes('://') ? SERVER_URL : `${window.location.protocol}//${SERVER_URL}`
    return new URL(path, base.replace(/^ws/, 'http')).href
}
