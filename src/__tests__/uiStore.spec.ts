import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useUiStore } from '@/store/UiStore'

describe('UiStore confirm', () => {
    beforeEach(() => setActivePinia(createPinia()))

    it('resolves with the chosen result', async () => {
        const ui = useUiStore()
        const p = ui.confirmActionAsync({ title: 'x' })
        expect(ui.isConfirmOpen).toBe(true)
        ui.resolveConfirm(true)
        await nextTick()
        await expect(p).resolves.toBe(true)
        expect(ui.isConfirmOpen).toBe(false)
    })

    it('a newer confirm resolves the previous one with false', async () => {
        const ui = useUiStore()
        const first = ui.confirmActionAsync({ title: 'a' })
        const second = ui.confirmActionAsync({ title: 'b' })
        await expect(first).resolves.toBe(false)
        expect(ui.confirmTitle).toBe('b')
        ui.resolveConfirm(true)
        await nextTick()
        await expect(second).resolves.toBe(true)
    })
})
