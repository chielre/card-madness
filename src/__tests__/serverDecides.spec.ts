import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { nextTick, ref } from 'vue'
import { i18n } from '@/i18n'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore } from '@/store/LobbyStore'
import DebugControls from '@/components/game/DebugControls.vue'
import LobbySettingsPanel from '@/components/screens/game/lobby/LobbySettingsPanel.vue'
import { usePendingSelections } from '@/components/game/usePendingSelections'
import { DEV, POINTS, RULES, SETTINGS } from './serverFixtures'

let pinia: Pinia
const mountWith = (component: any) => mount(component, { global: { plugins: [pinia, i18n] } })

const seed = () => {
    const lobby = useLobbyStore()
    lobby.applyServerState({
        lobbyId: '12345', host: 'me', phase: 'lobby', players: [{ id: 'me', name: 'Me' }], selectedPacks: [],
        settings: SETTINGS, config: { points: POINTS },
    })
    return lobby
}

describe('the server decides', () => {
    beforeEach(() => {
        pinia = createPinia()
        setActivePinia(pinia)
        useConnectionStore().$patch({ isConnected: true, playerId: 'me', rules: RULES, dev: DEV })
    })

    it('a setting only changes after the server confirmed it', async () => {
        const conn = useConnectionStore()
        const lobby = seed()
        let answer: (res: unknown) => void = () => {}
        const emit = vi.spyOn(conn, 'emitWithAck').mockImplementation(() => new Promise((resolve) => { answer = resolve as any }))
        const w = mountWith(LobbySettingsPanel)
        const input = (value: string) => w.get<HTMLInputElement>(`input[name="card-swap-setting"][value="${value}"]`)

        await input('off').setValue(true)
        await nextTick()
        expect(emit).toHaveBeenLastCalledWith('room:settings-update', { lobbyId: '12345', settings: { cardSwapEnabled: false } })
        expect(lobby.settings.cardSwapEnabled).toBe(true)
        expect(input('on').element.checked).toBe(true)

        answer({ ok: true, settings: { ...SETTINGS, cardSwapEnabled: false } })
        await flushPromises()
        expect(lobby.settings.cardSwapEnabled).toBe(false)
        expect(input('off').element.checked).toBe(true)
        w.unmount()
    })

    it('debug buttons follow the server flags', async () => {
        const conn = useConnectionStore()
        seed()
        const w = mountWith(DebugControls)
        expect(w.findAll('button')).toHaveLength(3)
        const emit = vi.spyOn(conn, 'emitWithAck').mockResolvedValue({ ok: true })
        await w.findAll('button')[0].trigger('click')
        expect(emit).toHaveBeenLastCalledWith('dev:next-phase', { lobbyId: '12345' })
        conn.dev = { skipName: false, phaseButtons: false, spawnBots: false }
        await nextTick()
        expect(w.findAll('button')).toHaveLength(0)
        w.unmount()
    })

    it('a pending selection is only locked by the server', async () => {
        vi.useFakeTimers()
        try {
            const el = document.createElement('div')
            const lobby = { currentRound: { playerSelectedCards: [{ playerId: 'me', locked: false }] } }
            const pending = usePendingSelections({
                lobby, playRef: ref(el), boardGridRef: ref(null), getCurrentPlayerId: () => 'me', lockBoostPulseMs: 1,
            })
            pending.startPendingSelection('me', 1000, 1000)
            await nextTick()
            await vi.advanceTimersByTimeAsync(5000)
            expect(pending.isCardLocked('me')).toBe(false)
            expect(el.classList.contains('set-pending')).toBe(true)

            lobby.currentRound.playerSelectedCards[0].locked = true
            pending.lockPendingSelection('me')
            expect(pending.isCardLocked('me')).toBe(true)
            expect(el.classList.contains('set-pending')).toBe(false)
        } finally {
            vi.useRealTimers()
        }
    })
})
