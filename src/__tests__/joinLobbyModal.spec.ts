import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { i18n } from '@/i18n'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore } from '@/store/LobbyStore'
import { useUiStore } from '@/store/UiStore'
import JoinLobbyModal from '@/components/modals/JoinLobbyModal.vue'
import { RULES } from './serverFixtures'

let pinia: Pinia
let wrapper: VueWrapper

const boxes = () => wrapper.findAll('input[data-reka-pin-input]')
const shownCode = () => boxes().map((box) => (box.element as HTMLInputElement).value).join('')

const openWithCode = async (code: string) => {
    wrapper = mount(JoinLobbyModal, { attachTo: document.body, global: { plugins: [pinia, i18n] } })
    useUiStore().openJoinLobby()
    await flushPromises()
    for (const [index, character] of Array.from(code).entries()) {
        await boxes()[index].setValue(character)
    }
    await flushPromises()
}

describe('JoinLobbyModal', () => {
    beforeEach(() => {
        pinia = createPinia()
        setActivePinia(pinia)
        ;(i18n.global.locale as any).value = 'en'
        useConnectionStore().$patch({ rules: RULES })
    })

    afterEach(() => {
        wrapper.unmount()
        vi.restoreAllMocks()
    })

    const mockLobby = (exists: () => Promise<boolean>) => {
        const lobby = useLobbyStore()
        return {
            check: vi.spyOn(lobby, 'checkLobbyExists').mockImplementation(exists),
            goToGame: vi.spyOn(lobby, 'goToGame').mockResolvedValue(undefined as any),
        }
    }

    it('joins as soon as the last digit is filled in, and closes', async () => {
        const { goToGame } = mockLobby(async () => true)
        await openWithCode('12345')
        expect(goToGame).toHaveBeenCalledWith('12345')
        expect(useUiStore().isJoinLobbyOpen).toBe(false)
    })

    it('has one box per digit and waits until all are filled', async () => {
        const { check } = mockLobby(async () => true)
        await openWithCode('123')
        expect(boxes()).toHaveLength(5)
        await wrapper.get('form').trigger('submit')
        expect(check).not.toHaveBeenCalled()
        expect(wrapper.get('form button').attributes('disabled')).toBeDefined()
    })

    it('ignores letters', async () => {
        mockLobby(async () => false)
        await openWithCode('12x')
        expect(shownCode()).toBe('12')
    })

    it('fills all boxes when a code is pasted', async () => {
        const { goToGame } = mockLobby(async () => true)
        await openWithCode('')
        await boxes()[0].trigger('paste', { clipboardData: { getData: () => ' 54 321 ' } })
        await flushPromises()
        expect(goToGame).toHaveBeenCalledWith('54321')
    })

    it('stays open with an error when the lobby does not exist', async () => {
        const { goToGame } = mockLobby(async () => false)
        await openWithCode('12345')
        expect(goToGame).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain("This lobby doesn't exist")
        expect(useUiStore().isJoinLobbyOpen).toBe(true)
    })

    it('shows an error when the server does not answer', async () => {
        mockLobby(async () => { throw new Error('timeout') })
        await openWithCode('12345')
        expect(wrapper.text()).toContain('Could not join')
    })

    it('does not enter a lobby after the player closed the modal', async () => {
        let answer = (_exists: boolean) => {}
        const { goToGame } = mockLobby(() => new Promise((resolve) => { answer = resolve }))
        await openWithCode('12345')
        useUiStore().closeJoinLobby()
        answer(true)
        await flushPromises()
        expect(goToGame).not.toHaveBeenCalled()
    })
})
