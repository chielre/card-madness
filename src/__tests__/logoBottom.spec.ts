import { describe, expect, it } from 'vitest'
import { visibleBottom } from '@/utils/logoBottom'

const image = (...rowAlphas: number[]) => rowAlphas.flatMap((alpha) => [0, 0, 0, 0, 0, 0, 0, alpha])

describe('visibleBottom', () => {
    it('skips the empty rows below a logo', () => {
        expect(visibleBottom(image(0, 255, 255, 0), 2, 4)).toBe(0.75)
        expect(visibleBottom(image(255, 10), 2, 2)).toBe(0.5)
    })

    it('uses the full height for a filled or empty image', () => {
        expect(visibleBottom(image(0, 255), 2, 2)).toBe(1)
        expect(visibleBottom(image(0, 0), 2, 2)).toBe(1)
    })
})
