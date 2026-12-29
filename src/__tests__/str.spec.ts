import { describe, expect, it } from 'vitest'
import { strLimit } from '@/utils/str'

describe('strLimit', () => {
    it('handles null/undefined', () => {
        expect(strLimit(null)).toBe('')
        expect(strLimit(undefined)).toBe('')
    })
    it('keeps short strings', () => {
        expect(strLimit('abc', 3)).toBe('abc')
    })
    it('cuts long strings including the end marker', () => {
        expect(strLimit('abcdefgh', 5)).toBe('ab...')
        expect(strLimit('abcdefgh', 2)).toBe('...')
        expect(strLimit(12345, 4, '-')).toBe('123-')
    })
})
