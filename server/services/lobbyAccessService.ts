import { LOBBY_SETTINGS_LIMITS } from '../config/lobbySettings.js'
import { hashPassword, verifyPassword } from '../utils/secrets.js'
import { isPasswordProtected } from './gameService.js'
import type { Room } from '../types/Room.js'

export const hashLobbyPassword = async (value: unknown): Promise<{ passwordHash?: string } | { error: string }> => {
    if (value === undefined || value === null) return {}
    if (typeof value !== 'string') return { error: 'invalid_payload' }
    if (!value.length) return { error: 'password_required' }
    if (value.length > LOBBY_SETTINGS_LIMITS.passwordMaxLength) return { error: 'password_too_long' }
    return { passwordHash: await hashPassword(value) }
}

export const checkLobbyPassword = async (game: Room, value: unknown): Promise<{ ok: true } | { error: string }> => {
    if (!isPasswordProtected(game)) return { ok: true }
    if (typeof value !== 'string' || !value.length) return { error: 'password_required' }
    if (value.length > LOBBY_SETTINGS_LIMITS.passwordMaxLength) return { error: 'wrong_password' }
    return await verifyPassword(value, game.passwordHash) ? { ok: true } : { error: 'wrong_password' }
}
