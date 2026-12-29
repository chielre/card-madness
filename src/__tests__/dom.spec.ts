import { describe, expect, it } from 'vitest'
import { cssAttr } from '@/utils/dom'

describe('cssAttr', () => {
    it('keeps plain ids and escapes quotes/backslashes/newlines', () => {
        expect(cssAttr('abc-123_X')).toBe('abc-123_X')
        expect(cssAttr('a"] , *[x="\\')).toBe('a\\"] , *[x=\\"\\\\')
        expect(cssAttr('a\nb')).toBe('a b')
        expect(cssAttr(42)).toBe('42')
        expect(cssAttr(null)).toBe('')
    })
})

import { makeRefSetter } from '@/utils/dom'
describe('makeRefSetter', () => {
    it('sets and deletes by id, ignores empty ids', () => {
        const map = new Map<string, HTMLElement>()
        const set = makeRefSetter(map)
        const el = document.createElement('div')
        set(el, 'a')
        set(el, '')
        expect([...map.keys()]).toEqual(['a'])
        set(null, 'a')
        expect(map.size).toBe(0)
    })
})
