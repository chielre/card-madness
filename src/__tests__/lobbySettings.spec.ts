import { describe, expect, it } from 'vitest'
import { DEFAULT_LOBBY_SETTINGS, LOBBY_SETTINGS_LIMITS, normalizeLobbySettings } from '@/types/lobbySettings'

describe('normalizeLobbySettings', () => {
    it('returns the defaults for empty input', () => {
        expect(normalizeLobbySettings()).toEqual(DEFAULT_LOBBY_SETTINGS)
        expect(normalizeLobbySettings(null)).toEqual(DEFAULT_LOBBY_SETTINGS)
        expect(normalizeLobbySettings({})).toEqual(DEFAULT_LOBBY_SETTINGS)
    })

    it('clamps numbers to the limits', () => {
        const s = normalizeLobbySettings({ roundCount: 99, roundTimeMs: 1, czarPickTimeMs: 10_000_000, czarRatingTimeMs: 0, selectionLockTimeMs: 999_999 })
        expect(s.roundCount).toBe(LOBBY_SETTINGS_LIMITS.roundCountMax)
        expect(s.roundTimeMs).toBe(LOBBY_SETTINGS_LIMITS.roundTimeMinMs)
        expect(s.czarPickTimeMs).toBe(LOBBY_SETTINGS_LIMITS.czarPickTimeMaxMs)
        expect(s.czarRatingTimeMs).toBe(LOBBY_SETTINGS_LIMITS.czarRatingTimeMinMs)
        expect(s.selectionLockTimeMs).toBe(LOBBY_SETTINGS_LIMITS.selectionLockTimeMaxMs)
    })

    it('rounds numbers and accepts numeric strings', () => {
        const s = normalizeLobbySettings({ roundCount: '3.6' as unknown as number, roundTimeMs: 45_000.4 })
        expect(s.roundCount).toBe(4)
        expect(s.roundTimeMs).toBe(45_000)
    })

    it('falls back to defaults for non-numbers and non-booleans', () => {
        const s = normalizeLobbySettings({ roundCount: 'abc' as unknown as number, keepLobbyOpen: 'no' as unknown as boolean, cardSwapEnabled: 0 as unknown as boolean })
        expect(s.roundCount).toBe(DEFAULT_LOBBY_SETTINGS.roundCount)
        expect(s.keepLobbyOpen).toBe(DEFAULT_LOBBY_SETTINGS.keepLobbyOpen)
        expect(s.cardSwapEnabled).toBe(DEFAULT_LOBBY_SETTINGS.cardSwapEnabled)
    })

    it('keeps real booleans', () => {
        const s = normalizeLobbySettings({ keepLobbyOpen: false, cardSwapEnabled: false, czarRatingEnabled: false })
        expect(s.keepLobbyOpen).toBe(false)
        expect(s.cardSwapEnabled).toBe(false)
        expect(s.czarRatingEnabled).toBe(false)
    })

    it('normalizes visibility and max players', () => {
        expect(normalizeLobbySettings({ visibility: 'nope' as never }).visibility).toBe('private')
        expect(normalizeLobbySettings({ visibility: 'password' }).visibility).toBe('password')
        expect(normalizeLobbySettings({ maxPlayers: 1 }).maxPlayers).toBe(LOBBY_SETTINGS_LIMITS.maxPlayersMin)
        expect(normalizeLobbySettings({ maxPlayers: 50 }).maxPlayers).toBe(LOBBY_SETTINGS_LIMITS.maxPlayersMax)
    })
})
