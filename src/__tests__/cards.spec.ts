import { describe, expect, it, vi } from 'vitest'
import { getBlackCardAnswerCount, hydrateCardText, resolveBlackCard, resolveWhiteCards, tryResolveWhiteCards } from '@/utils/cards'

type CardJson = { black: string[]; white: string[] }
const cardJsons = import.meta.glob('/packs/*/cards/*.json', { eager: true, import: 'default' }) as Record<string, CardJson>
const nl = cardJsons['/packs/cm_base/cards/nl.json']
const en = cardJsons['/packs/cm_base/cards/en.json']

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const findIndex = (list: string[], fn: (t: string) => boolean) => list.findIndex(fn)

describe.skipIf(!nl || !en)('utils/cards (cm_base)', () => {
    const plainWhite = findIndex(nl.white, (t) => !t.includes(':name') && !/[<>&]/.test(t))
    const nameWhite = findIndex(nl.white, (t) => (t.match(/:name/g) ?? []).length === 1)
    const singleBlack = findIndex(nl.black, (t) => (t.match(/:answer/g) ?? []).length === 1 && !t.includes(':name'))
    const multiBlack = findIndex(nl.black, (t) => (t.match(/:answer/g) ?? []).length >= 2 && !t.includes(':name'))
    const nameBlack = findIndex(nl.black, (t) => t.includes(':name'))

    it('resolves a plain white card per language', () => {
        expect(resolveWhiteCards([{ pack: 'cm_base', card_id: plainWhite }], 'nl')).toEqual([
            { pack: 'cm_base', card_id: plainWhite, name: undefined, text: esc(nl.white[plainWhite]) },
        ])
        expect(resolveWhiteCards([{ pack: 'cm_base', card_id: plainWhite }], 'en')[0].text).toBe(esc(en.white[plainWhite]))
    })

    it('hydrates :name with an escaped span', () => {
        const [card] = resolveWhiteCards([{ pack: 'cm_base', card_id: nameWhite, name: '<b>Bob</b>' }], 'nl')
        expect(card.name).toBe('<b>Bob</b>')
        expect(card.text).toBe(esc(nl.white[nameWhite]).replace(':name', '<span class="card-name">&lt;b&gt;Bob&lt;/b&gt;</span>'))
    })

    it('uses names[] in order and repeats the last one', () => {
        const text = nl.black[nameBlack]
        const count = (text.match(/:name/g) ?? []).length
        const names = ['Ann']
        const resolved = resolveBlackCard({ pack: 'cm_base', card_id: nameBlack, names }, undefined, 'nl').text
        expect(resolved.match(/<span class="card-name">Ann<\/span>/g)?.length).toBe(count)
    })

    it('fills :answer with ______ when no answer is given', () => {
        const res = resolveBlackCard({ pack: 'cm_base', card_id: singleBlack }, undefined, 'nl')
        expect(res).toEqual({
            pack: 'cm_base',
            card_id: singleBlack,
            text: esc(nl.black[singleBlack]).replace(':answer', '<span class="card-answer">______</span>'),
        })
        expect(resolveBlackCard({ pack: 'cm_base', card_id: singleBlack }, '   ', 'nl').text)
            .toContain('<span class="card-answer">______</span>')
    })

    it('fills :answer with a string or an array of answers (html kept as-is)', () => {
        expect(resolveBlackCard({ pack: 'cm_base', card_id: singleBlack }, '<i>x</i>', 'nl').text)
            .toBe(esc(nl.black[singleBlack]).replace(':answer', '<span class="card-answer"><i>x</i></span>'))
        const multi = resolveBlackCard({ pack: 'cm_base', card_id: multiBlack }, ['A'], 'nl').text
        expect(multi).toContain('<span class="card-answer">A</span>')
        expect(multi).toContain('<span class="card-answer">______</span>')
    })

    it('counts answer slots', () => {
        expect(getBlackCardAnswerCount({ pack: 'cm_base', card_id: singleBlack }, 'nl')).toBe(1)
        expect(getBlackCardAnswerCount({ pack: 'cm_base', card_id: multiBlack }, 'nl'))
            .toBe((nl.black[multiBlack].match(/:answer/g) ?? []).length)
        expect(getBlackCardAnswerCount({ pack: 'cm_base', card_id: 999999 }, 'nl')).toBe(0)
        expect(getBlackCardAnswerCount({ pack: 'nope', card_id: 0 }, 'nl')).toBe(0)
    })

    it('falls back to the pack fallback language for an unknown locale', () => {
        expect(resolveWhiteCards([{ pack: 'cm_base', card_id: plainWhite }], 'xx')[0].text).toBe(esc(en.white[plainWhite]))
    })

    it('throws on unknown pack / card', () => {
        expect(() => resolveWhiteCards([{ pack: 'nope', card_id: 0 }], 'nl')).toThrow('Unknown pack: nope')
        expect(() => resolveWhiteCards([{ pack: 'cm_base', card_id: 999999 }], 'nl')).toThrow(/Unknown white card_id/)
        expect(() => resolveBlackCard({ pack: 'nope', card_id: 0 }, undefined, 'nl')).toThrow('Unknown pack: nope')
        expect(() => resolveBlackCard({ pack: 'cm_base', card_id: 999999 }, undefined, 'nl')).toThrow(/Unknown black card_id/)
    })

    it('tryResolveWhiteCards skips unknown cards instead of throwing', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => { })
        const res = tryResolveWhiteCards([{ pack: 'nope', card_id: 0 }, { pack: 'cm_base', card_id: plainWhite }, { pack: 'cm_base', card_id: 999999 }], 'nl')
        expect(res.map((c) => c.card_id)).toEqual([plainWhite])
        expect(warn).toHaveBeenCalledTimes(2)
        warn.mockRestore()
    })

    it('caches the per-language pick (same object on repeat calls is not observable, results are equal)', () => {
        const a = resolveWhiteCards([{ pack: 'cm_base', card_id: plainWhite }], 'nl')
        const b = resolveWhiteCards([{ pack: 'cm_base', card_id: plainWhite }], 'nl')
        expect(a).toEqual(b)
    })
})

describe('hydrateCardText escaping', () => {
    it('escapes html in card text, keeps :name/:answer spans', () => {
        expect(hydrateCardText('<img src=x onerror=alert(1)> & :name', 'Bob'))
            .toBe('&lt;img src=x onerror=alert(1)&gt; &amp; <span class="card-name">Bob</span>')
        expect(hydrateCardText("It's :answer", undefined, undefined, '<b>x</b>'))
            .toBe('It&#39;s <span class="card-answer"><b>x</b></span>')
    })
})
