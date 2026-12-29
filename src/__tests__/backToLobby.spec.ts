import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { defineComponent, h } from 'vue'
import gsap from 'gsap'

vi.mock('howler', () => ({ Howl: class { on() { return this } once() { return this } } }))

import { useLobbyStore } from '@/store/LobbyStore'
import GameScreen from '@/components/screens/Game.vue'

const LobbyStub = defineComponent({
    methods: { openReadyModal() { }, closeReadyModal() { } },
    render: () => h('section', { class: 'lobby-stub' }),
})
const BoardStub = defineComponent({
    methods: { playEntrance() { } },
    render: () => h('section', { class: 'board-stub' }),
})

const IntroStub = defineComponent({
    methods: { runIntroAnimation() { } },
    render: () => h('section'),
})

let pinia: Pinia

beforeAll(() => { gsap.ticker.lagSmoothing(0) })
beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
})
afterEach(() => { document.body.innerHTML = '' })

it.each([['results'], ['intro']])('shows the lobby again after the intro when returning from %s', async (from) => {
    const lobby = useLobbyStore()
    lobby.phase = 'lobby' as any
    const w = shallowMount(GameScreen, {
        attachTo: document.body,
        global: { plugins: [pinia], stubs: { LobbyScreen: LobbyStub, IntroScreen: IntroStub, BoardScreen: BoardStub } },
    })
    const go = async (phase: string) => { lobby.phase = phase as any; await flushPromises() }
    const el = w.find('.lobby-stub').element as HTMLElement

    for (let game = 0; game < 2; game++) {
        await go('starting')
        await go('intro')
        gsap.getTweensOf(el)[0]!.progress(1)
        expect(el.style.visibility).toBe('hidden')

        if (from !== 'intro') for (const phase of ['board', from]) await go(phase)
        await go('lobby')
        expect(gsap.getTweensOf(el)).toHaveLength(0)
        for (const prop of ['opacity', 'visibility', 'transform', 'display'] as const) expect(el.style[prop]).toBe('')
    }
    w.unmount()
})
