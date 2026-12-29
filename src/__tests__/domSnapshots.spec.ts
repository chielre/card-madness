import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'

const fakeSocket = {
    id: 'me',
    connected: true,
    emit: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    timeout: () => ({ emit: (_e: string, _p: unknown, cb: (err: null, res: unknown) => void) => cb(null, {}) }),
}

vi.mock('@/ws/socket', () => ({
    getSocket: () => fakeSocket,
    connectSocket: async () => fakeSocket,
}))

vi.mock('howler', () => {
    class Howl {
        constructor(public opts: any) { }
        state() { return 'loaded' }
        playing() { return false }
        play() { return 1 }
        stop() { return this }
        volume() { return 0.5 }
        fade() { return this }
        unload() { }
        on() { return this }
        once() { return this }
        off() { return this }
    }
    return { Howl }
})

import { i18n } from '@/i18n'
import router from '@/router'
import { useLobbyStore } from '@/store/LobbyStore'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useUiStore } from '@/store/UiStore'

import { DEV, POINTS, RULES, SETTINGS } from './serverFixtures'
import { installPacks } from './packFixtures'
import GameScreen from '@/components/screens/Game.vue'
import JoinScreen from '@/components/screens/Join.vue'
import MainPage from '@/pages/Main.vue'
import CreateLobbyPage from '@/pages/CreateLobby.vue'
import PublicLobbiesPage from '@/pages/PublicLobbies.vue'
import ConnectionErrorPage from '@/pages/ConnectionError.vue'
import SettingsModal from '@/components/modals/SettingsModal.vue'
import ConfirmModal from '@/components/modals/ConfirmModal.vue'

const players = () => ([
    { id: 'me', name: 'Me', ready: true, points: 3, white_cards: [{ pack: 'cm_base', card_id: 1 }, { pack: 'cm_base', card_id: 2 }] },
    { id: 'p2', name: 'Two', ready: false, points: 6, white_cards: [] },
    { id: 'p3', name: 'Three', ready: true, points: 0, white_cards: [] },
])

let pinia: Pinia

const mountWith = (component: any, props: Record<string, unknown> = {}) =>
    mount(component, {
        props,
        attachTo: document.body,
        global: { plugins: [pinia, i18n, router] },
    })

const clean = (html: string) => html
    .replace(/ style="[^"]*"/g, '')
    .replace(/data-v-[a-z0-9]+/g, 'data-v')

const seed = (phase: string, extra: Record<string, unknown> = {}) => {
    const lobby = useLobbyStore()
    lobby.applyServerState({
        lobbyId: '12345', host: 'me', phase, players: players() as any, selectedPacks: ['cm_base'] as any,
        currentRoundNumber: 1, gameRound: 1, settings: SETTINGS, config: { points: POINTS },
        ...extra,
    } as any)
    return lobby
}

const round = (czar: string, entries: any[] = [], selectedCard: any = null) => ({
    cardSelector: { player: czar, selectedCard },
    blackCard: { pack: 'cm_base', card_id: 0 },
    playerSelectedCards: entries,
})

describe('DOM snapshots', () => {
    beforeAll(async () => {
        await router.push('/')
        await router.isReady()
        await installPacks()
    })

    beforeEach(() => {
        pinia = createPinia()
        setActivePinia(pinia)
        ;(i18n.global.locale as any).value = 'nl'
        useConnectionStore().$patch({ isConnected: true, playerId: 'me', rules: RULES, dev: DEV })
        vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['nl'])
    })

    afterEach(() => {
        document.body.innerHTML = ''
        vi.restoreAllMocks()
    })

    it('Game screen – lobby phase (host)', async () => {
        seed('lobby')
        const w = mountWith(GameScreen)
        await flushPromises()
        expect(clean(w.html())).toMatchSnapshot()
        w.unmount()
    })

    it('Game screen – lobby phase (guest)', async () => {
        const lobby = seed('lobby')
        lobby.host = 'p2'
        lobby.setLobbySettings({ czarRatingEnabled: false })
        const w = mountWith(GameScreen)
        await flushPromises()
        expect(clean(w.html())).toMatchSnapshot()
        w.unmount()
    })

    it('Game screen – board phase (player)', async () => {
        seed('board', {
            currentRound: round('p2', [{ playerId: 'p3', cards: null, locked: true }]),
            roundTimerDurationMs: 60000, roundTimerExpiresAt: Date.now() + 60000,
        })
        const w = mountWith(GameScreen)
        await flushPromises()
        expect(clean(w.html())).toMatchSnapshot()
        w.unmount()
    })

    it('Game screen – board phase (czar, waiting player)', async () => {
        const lobby = seed('board', { currentRound: round('me') })
        lobby.players[0].eligibleFromRound = 1
        const w = mountWith(GameScreen)
        await flushPromises()
        expect(clean(w.html())).toMatchSnapshot()
        w.unmount()
    })

    it('Game screen – czar phase', async () => {
        seed('czar', {
            currentRound: round('me', [
                { playerId: 'p2', cards: [{ pack: 'cm_base', card_id: 3 }], locked: true },
                { playerId: 'p3', cards: [{ pack: 'cm_base', card_id: 4 }], locked: true },
            ]),
        })
        const w = mountWith(GameScreen)
        await flushPromises()
        expect(clean(w.html())).toMatchSnapshot()
        w.unmount()
    })

    it('Game screen – czar-result reveal (static part)', async () => {
        const lobby = seed('czar', {
            currentRound: round('p2', [
                { playerId: 'me', cards: [{ pack: 'cm_base', card_id: 3 }], locked: true },
                { playerId: 'p3', cards: [{ pack: 'cm_base', card_id: 4 }], locked: true },
            ]),
        })
        const w = mountWith(GameScreen)
        await flushPromises()
        lobby.setCurrentRound(round('p2', lobby.currentRound!.playerSelectedCards, { playerId: 'me', cards: [{ pack: 'cm_base', card_id: 3 }] }) as any)
        lobby.setPhase('czar-result')
        await flushPromises()
        await nextTick()
        await flushPromises()
        expect(clean(w.html())).toMatchSnapshot()
        expect(document.querySelectorAll('.czar-blackcard-clone').length).toBe(1)
        expect(document.querySelectorAll('.czar-whitecard-clone').length).toBe(1)
        w.unmount()
        expect(document.querySelectorAll('.czar-blackcard-clone').length).toBe(0)
    })

    it('Game screen – final results', async () => {
        seed('results')
        const w = mountWith(GameScreen)
        await flushPromises()
        expect(clean(w.html())).toMatchSnapshot()
        w.unmount()
    })

    it('Join screen', async () => {
        const w = mountWith(JoinScreen, { nameInput: 'Bob', errorMessage: 'Fout' })
        expect(clean(w.html())).toMatchSnapshot()
        const input = w.get('input')
        expect((input.element as HTMLInputElement).value).toBe('Bob')
        await input.setValue('Alice')
        expect(w.emitted('update:nameInput')?.at(-1)).toEqual(['Alice'])
        w.unmount()
    })

    it('pages', async () => {
        for (const page of [MainPage, CreateLobbyPage, PublicLobbiesPage, ConnectionErrorPage]) {
            const w = mountWith(page)
            await flushPromises()
            expect(clean(w.html())).toMatchSnapshot()
            w.unmount()
        }
    })

    it('settings + confirm modal', async () => {
        const Host = defineComponent({ render: () => h('div', [h(SettingsModal), h(ConfirmModal)]) })
        const w = mountWith(Host)
        const ui = useUiStore()
        ui.openSettings()
        ui.confirmAction({ title: 'T', message: 'M', confirmText: 'Ja', cancelText: 'Nee', destructive: true })
        await flushPromises()
        await nextTick()
        expect(clean(w.html())).toMatchSnapshot()
        w.unmount()
    })
})
