import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const listeners: Record<string, (...args: any[]) => any> = {}
const managerListeners: Record<string, () => void> = {}
let hello: any = {}
const socket = {
    id: 'sock-1',
    connected: true,
    active: true,
    on: (event: string, fn: any) => { listeners[event] = fn },
    io: { on: (event: string, fn: any) => { managerListeners[event] = fn } },
    timeout: () => ({ emitWithAck: vi.fn(async () => hello) }),
}
vi.mock('@/ws/socket', () => ({ connectSocket: vi.fn(async () => socket), getSocket: () => socket }))

import { useConnectionStore } from '@/store/ConnectionStore'
import { DEV, RULES } from './serverFixtures'
import { getSessionAuth } from '@/utils/session'
import { serverNow, syncServerClock } from '@/utils/serverClock'
import { findOutdatedPacks, hashText, packVersion } from '@/utils/packVersions'

describe('session', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        syncServerClock(0, 0, 0)
    })

    it('keeps the same token within a tab', () => {
        expect(getSessionAuth()).toEqual(getSessionAuth())
        expect(getSessionAuth().token).toHaveLength(64)
        expect(getSessionAuth().device).not.toBe(getSessionAuth().token)
    })

    it('keeps the player during a reconnect and drops it when that fails', async () => {
        const conn = useConnectionStore()
        hello = { playerId: 'p_1', serverTime: Date.now() + 10_000, lobbyId: '12345', packs: {}, rules: RULES, dev: DEV }
        await conn.connect()
        expect(conn.$state).toMatchObject({ isConnected: true, playerId: 'p_1', sessionLobbyId: '12345', rules: RULES, dev: DEV })
        expect(serverNow() - Date.now()).toBeGreaterThan(9_000)

        listeners.disconnect()
        expect(conn.$state).toMatchObject({ isConnected: false, isReconnecting: true, playerId: 'p_1' })
        await listeners.connect()
        expect(conn.$state).toMatchObject({ isConnected: true, isReconnecting: false, reconnectTick: 1 })

        listeners.disconnect()
        managerListeners.reconnect_failed()
        expect(conn.$state).toMatchObject({ isConnected: false, isReconnecting: false, playerId: null })
    })

    it('finds packs that differ from the server', () => {
        expect(hashText('card madness')).toBe('23zsvvx58x7')
        const version = packVersion({ nl: { black: ['a'], white: ['b'] }, en: { black: [], white: ['c'] } })
        expect(packVersion({ en: { white: ['c'] }, nl: { white: ['b'], black: ['a'] } })).toBe(version)
        expect(findOutdatedPacks({ a: version, b: 'x', c: 'y' }, { a: version, b: 'z' })).toEqual(['b', 'c'])
    })
})
