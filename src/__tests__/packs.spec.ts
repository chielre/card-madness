import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { CARDS, PACKS, respondWithCards } from './packFixtures'

const freshModules = async () => {
    vi.resetModules()
    const packs = await import('@/utils/packs')
    const cards = await import('@/utils/cards')
    const { i18n } = await import('@/i18n')
    return { ...packs, ...cards, setLanguage: (language: string) => { (i18n.global.locale as any).value = language } }
}

describe('packs from the server', () => {
    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => { })
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllEnvs()
        vi.restoreAllMocks()
    })

    it('turns the list of the server into packs with full links', async () => {
        const { setPacks, getBasePackById, resolvePacks } = await freshModules()
        expect(resolvePacks()).toEqual([])
        setPacks(PACKS)
        const base = new URL(getBasePackById('cm_base')!.logoUrl)
        expect(base.protocol).toMatch(/^https?:$/)
        expect(base.pathname).toBe('/packs/cm_base/5/logo.png')
        expect(getBasePackById('cm_base')).toMatchObject({ nsfw: false, partnerUrl: '', musicUrl: '', deprecated: false, backgroundColors: ['#111111', '#222222'] })
        expect(getBasePackById('other')).toMatchObject({ name: 'other', nsfw: true, deprecated: true, deprecatedNote: 'Gone soon' })
        expect(getBasePackById('nope')).toBeNull()
    })

    it('keeps the image of an author apart from that of a partner', async () => {
        const { setPacks, getBasePackById } = await freshModules()
        setPacks([{ ...PACKS[0], assets: { author: '/packs/cm_base/9/author.png' } }, PACKS[1]])
        expect(new URL(getBasePackById('cm_base')!.authorUrl).pathname).toBe('/packs/cm_base/9/author.png')
        expect(getBasePackById('cm_base')!.partnerUrl).toBe('')
        expect(getBasePackById('other')!.authorUrl).toBe('')
    })

    it('makes http links from a websocket address', async () => {
        vi.stubEnv('VITE_WS_SERVER_URL', 'wss://play.test')
        const { setPacks, getBasePackById } = await freshModules()
        setPacks(PACKS)
        expect(getBasePackById('cm_base')!.logoUrl).toBe('https://play.test/packs/cm_base/5/logo.png')
    })

    it('downloads cards once, when they are needed, and then updates the text', async () => {
        const fetchMock = vi.fn(respondWithCards)
        vi.stubGlobal('fetch', fetchMock)
        const { setPacks, tryResolveWhiteCards, loadCards } = await freshModules()
        setPacks(PACKS)
        expect(fetchMock).not.toHaveBeenCalled()

        const language = { value: 'en' }
        const hand = computed(() => tryResolveWhiteCards([{ pack: 'cm_base', card_id: 0 }], language.value).map((c) => c.text))
        expect(hand.value).toEqual([])
        expect(console.warn).not.toHaveBeenCalled()
        await loadCards(['cm_base'], 'en')
        expect(hand.value).toEqual([CARDS.en.white[0]])
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(tryResolveWhiteCards([{ pack: 'cm_base', card_id: 0 }], 'nl')[0].text).toBe(CARDS.en.white[0])
        await loadCards(['cm_base'], 'nl')
        expect(tryResolveWhiteCards([{ pack: 'cm_base', card_id: 0 }], 'nl')[0].text).toBe(CARDS.nl.white[0])
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('tries again when a download fails', async () => {
        vi.useFakeTimers()
        const fetchMock = vi.fn(respondWithCards).mockRejectedValueOnce(new Error('offline'))
        vi.stubGlobal('fetch', fetchMock)
        const { setPacks, loadCards, getBlackCardAnswerCount } = await freshModules()
        setPacks(PACKS)
        const done = loadCards(['cm_base'], 'en')
        await vi.advanceTimersByTimeAsync(1000)
        await done
        expect(fetchMock).toHaveBeenCalledTimes(2)
        expect(getBlackCardAnswerCount({ pack: 'cm_base', card_id: 1 }, 'en')).toBe(2)
    })

    it('shows the pack text in the active language', async () => {
        const { setPacks, resolvePacks, setLanguage } = await freshModules()
        setPacks(PACKS)
        setLanguage('nl')
        expect(resolvePacks()[0]).toMatchObject({ name: 'Testpack', description: 'Een pack voor de tests' })
        setLanguage('en')
        expect(resolvePacks()[0]).toMatchObject({ name: 'Test pack', description: 'A pack for the tests' })
    })
})
