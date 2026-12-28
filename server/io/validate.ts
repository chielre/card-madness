import { MAX_ANSWER_SLOTS } from '../config/cards.js'
import { DEFAULT_PLAYER_NAME, MAX_PLAYER_NAME_LENGTH } from '../config/player.js'
import { PHASE_SET_DURATION_MAX_MS, PHASE_SET_DURATION_MIN_MS } from '../config/limits.js'
import { PHASES } from '../services/gameService.js'
import { getPacks, packExists } from '../utils/packs.js'

export const INVALID = { error: 'invalid_payload' } as const

export const isLobbyId = (v: unknown): v is string => typeof v === 'string' && /^\d{5}$/.test(v)

export const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64

export const isCardRef = (c: any) =>
    !!c && typeof c === 'object' && typeof c.pack === 'string' && Number.isInteger(c.card_id) && c.card_id >= 0

export const isCardSet = (v: unknown): v is { pack: string, card_id: number }[] =>
    Array.isArray(v) && v.length >= 1 && v.length <= MAX_ANSWER_SLOTS && v.every(isCardRef)

export const isPhase = (v: unknown) => PHASES.includes(v as any)

export const isVote = (v: unknown) => v === 'up' || v === 'down'

export const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export const isPlainObject = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v)

export const isOptionalDuration = (v: unknown) =>
    v === undefined || v === null || (Number.isInteger(v) && (v as number) >= PHASE_SET_DURATION_MIN_MS && (v as number) <= PHASE_SET_DURATION_MAX_MS)

export const isPackList = (v: unknown): v is string[] =>
    Array.isArray(v) && v.length <= getPacks().length && v.every((id) => typeof id === 'string' && packExists(id))

export const parseName = (value: unknown): { name: string } | { error: string } => {
    if (value === undefined || value === null) value = ''
    if (typeof value !== 'string') return INVALID
    const name = value.trim()
    if (name.length > MAX_PLAYER_NAME_LENGTH) return { error: 'name_too_long' }
    return { name: name || DEFAULT_PLAYER_NAME }
}
