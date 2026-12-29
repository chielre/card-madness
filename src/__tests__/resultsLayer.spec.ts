import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import gsap from 'gsap'

vi.mock('howler', () => ({ Howl: class { on() { return this } once() { return this } play() { return 1 } playing() { return false } state() { return 'loaded' } volume() { return 0 } fade() { return this } stop() { return this } } }))

import { i18n } from '@/i18n'
import { useLobbyStore } from '@/store/LobbyStore'
import ResultsScreen from '@/components/screens/game/Results.vue'
import { installPacks } from './packFixtures'
import { POINTS, SETTINGS } from './serverFixtures'

let pinia: Pinia
let w: VueWrapper<any>
const layer = () => w.find('.fixed.inset-0')

beforeAll(installPacks)
beforeEach(async () => {
    pinia = createPinia()
    setActivePinia(pinia)
    const card = { pack: 'cm_base', card_id: 1 }
    useLobbyStore().applyServerState({
        lobbyId: '12345', host: 'p1', phase: 'czar-result', selectedPacks: ['cm_base'], currentRoundNumber: 1, gameRound: 1, settings: SETTINGS, config: { points: POINTS },
        players: [{ id: 'p1', name: 'One', ready: true, points: 0, white_cards: [] }, { id: 'p2', name: 'Two', ready: true, points: 0, white_cards: [] }],
        currentRound: { cardSelector: { player: 'p1', selectedCard: { playerId: 'p2', cards: [card] } }, blackCard: { pack: 'cm_base', card_id: 0 }, playerSelectedCards: [{ playerId: 'p2', cards: [card] }] },
    } as any)
    w = mount(ResultsScreen, { attachTo: document.body, global: { plugins: [pinia, i18n] } })
    await w.vm.startCzarResultAnimation()
    await flushPromises()
})
afterEach(() => {
    w.unmount()
    document.body.innerHTML = ''
})

it('covers the board only during the czar result', async () => {
    expect(layer().classes()).not.toContain('pointer-events-none')
    useLobbyStore().phase = 'board' as any
    w.vm.startCzarResultOutroAnimation()
    await flushPromises()
    expect(layer().classes()).toContain('pointer-events-none')
})

it('is gone when no outro follows, as before a new czar vote', async () => {
    useLobbyStore().phase = 'czar-selection' as any
    w.vm.resetCzarResultAnimation()
    await flushPromises()
    expect(layer().exists()).toBe(false)
})

it('is gone after the outro', async () => {
    w.vm.startCzarResultOutroAnimation()
    gsap.globalTimeline.getChildren(false, false, true).forEach((tl) => tl.progress(1))
    await flushPromises()
    expect(layer().exists()).toBe(false)
})
