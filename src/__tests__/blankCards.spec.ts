import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import BlankCardModal from '@/components/modals/game/BlankCardModal.vue'
import { i18n } from '@/i18n'
import { useConnectionStore } from '@/store/ConnectionStore'
import { blackCardFontSize, isWrittenCard, resolveBlackCard, tryResolveWhiteCards, whiteCardFaceHtml } from '@/utils/cards'
import { installPacks } from './packFixtures'
import { RULES } from './serverFixtures'

const card = { pack: '@blank', card_id: 7, text: '', unfilled: true }

describe('blank cards', () => {
    beforeAll(installPacks)

    beforeEach(() => {
        setActivePinia(createPinia())
        useConnectionStore().$patch({ rules: RULES })
    })

    it('resolves without a pack, escapes the text and leaves placeholders alone', () => {
        const [empty, filled] = tryResolveWhiteCards([
            { pack: '@blank', card_id: 1, blank: true },
            { pack: '@blank', card_id: 2, blank: true, text: '<img src=x onerror=alert(1)> :name :answer $&' },
        ])
        expect(empty).toMatchObject({ text: '', unfilled: true })
        expect(filled).toMatchObject({ text: '&lt;img src=x onerror=alert(1)&gt; :name :answer $&amp;', unfilled: false })
        expect(resolveBlackCard({ pack: 'cm_base', card_id: 0 }, [filled.text]).text).toContain(`<span class="card-answer">${filled.text}</span>`)
    })

    it('marks only filled blank cards as written and gives long texts a smaller size', () => {
        const [empty, short, long, normal] = tryResolveWhiteCards([
            { pack: '@blank', card_id: 1, blank: true },
            { pack: '@blank', card_id: 2, blank: true, text: 'kort' },
            { pack: '@blank', card_id: 3, blank: true, text: 'W'.repeat(80) },
            { pack: 'cm_base', card_id: 0 },
        ])
        expect([empty, short, long, normal].map(isWrittenCard)).toEqual([false, true, true, false])
        expect(whiteCardFaceHtml(normal)).toBe(normal.text)
        const size = (html: string) => parseFloat(html.match(/font-size: ([\d.]+)cqw/)![1])
        expect(size(whiteCardFaceHtml(short))).toBe(14.5)
        expect(size(whiteCardFaceHtml(long))).toBeLessThan(12)
        expect(blackCardFontSize([normal], 'Test ______')).toBe('')
        expect(parseFloat(blackCardFontSize([long], 'Test ______'))).toBeLessThan(17)
    })

    const mountModal = async () => {
        const w = mount(BlankCardModal, { props: { card: null as typeof card | null }, global: { plugins: [i18n] } })
        await w.setProps({ card })
        await flushPromises()
        return w
    }

    it('sends the text and closes', async () => {
        const send = vi.spyOn(useConnectionStore(), 'emitWithAck').mockResolvedValue({ ok: true })
        const w = await mountModal()
        expect(w.find('textarea').attributes('maxlength')).toBe('80')
        await w.find('form').trigger('submit')
        expect(send).not.toHaveBeenCalled()
        await w.find('textarea').setValue('mijn tekst')
        await w.find('form').trigger('submit')
        await flushPromises()
        expect(send).toHaveBeenCalledWith('player:card-fill', { lobbyId: '', card: { pack: '@blank', card_id: 7 }, text: 'mijn tekst' })
        expect(w.emitted('close')).toHaveLength(1)
    })

    it('stays open with the text when saving fails, and keeps the draft when it is reopened', async () => {
        vi.spyOn(useConnectionStore(), 'emitWithAck').mockResolvedValue({ error: 'timeout' })
        const w = await mountModal()
        await w.find('textarea').setValue('mijn tekst')
        await w.find('form').trigger('submit')
        await flushPromises()
        expect(w.emitted('close')).toBeUndefined()
        expect(w.find('[role="alert"]').exists()).toBe(true)
        await w.setProps({ card: null })
        await w.setProps({ card })
        await flushPromises()
        expect((w.find('textarea').element as HTMLTextAreaElement).value).toBe('mijn tekst')
    })
})
