import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { i18n } from '@/i18n'
import router from '@/router'
import { useLobbyStore } from '@/store/LobbyStore'
import MainPage from '@/pages/Main.vue'

let pinia: Pinia

const mountMain = async () => {
    const wrapper = mount(MainPage, { global: { plugins: [pinia, i18n, router] } })
    await flushPromises()
    return wrapper
}

describe('public lobbies badge on the home page', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        pinia = createPinia()
        setActivePinia(pinia)
        ;(i18n.global.locale as any).value = 'en'
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.restoreAllMocks()
    })

    it('follows the number of lobbies and is hidden when there are none', async () => {
        const list = vi.spyOn(useLobbyStore(), 'fetchLobbyList').mockResolvedValue([{}, {}] as any)
        const wrapper = await mountMain()
        const button = () => wrapper.findAll('button').find((b) => b.text().includes('Public lobbies'))!
        expect(button().text()).toContain('2')

        list.mockResolvedValue([])
        await vi.advanceTimersByTimeAsync(5000)
        expect(button().text()).toBe('Public lobbies')

        wrapper.unmount()
        const calls = list.mock.calls.length
        await vi.advanceTimersByTimeAsync(20000)
        expect(list.mock.calls.length).toBe(calls)
    })
})
