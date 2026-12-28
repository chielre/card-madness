import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAnswerTextsFromHtml, useBlackCardTypewriter } from '@/composables/useBlackCardTypewriter'

const template = 'A <span class="card-answer">______</span> and <span class="card-answer">______</span>'

describe('useBlackCardTypewriter', () => {
    afterEach(() => vi.useRealTimers())

    it('extracts answer texts', () => {
        expect(getAnswerTextsFromHtml(template)).toEqual(['______', '______'])
        expect(getAnswerTextsFromHtml('<span class="card-answer"> x <b>y</b> </span>')).toEqual(['x y'])
        expect(getAnswerTextsFromHtml('none')).toEqual([])
    })

    it('typeFromTo grows to the targets and ends exactly on them', async () => {
        vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
        const el = document.createElement('div')
        const tw = useBlackCardTypewriter()
        tw.typeFromTo(el, template, ['hello world', ''], 100)
        const answers = () => Array.from(el.querySelectorAll('.card-answer')).map((a) => a.textContent)
        expect(answers()).toEqual(['______', '______'])
        vi.advanceTimersByTime(50)
        const mid = answers()
        expect(mid[0]!.length).toBeGreaterThan(0)
        expect(mid[0]!.length).toBeLessThan('hello world'.length)
        vi.advanceTimersByTime(100)
        expect(answers()).toEqual(['hello world', '______'])
    })

    it('typeIn types from empty and cancel stops it', () => {
        vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
        const el = document.createElement('div')
        el.innerHTML = template
        const tw = useBlackCardTypewriter()
        tw.typeIn(el, template, 'A <span class="card-answer">cat</span> and <span class="card-answer">dog</span>', 100)
        vi.advanceTimersByTime(200)
        expect(Array.from(el.querySelectorAll('.card-answer')).map((a) => a.textContent)).toEqual(['cat', 'dog'])
        tw.typeIn(el, template, 'A <span class="card-answer">zebra</span>', 100)
        tw.cancel()
        vi.advanceTimersByTime(200)
        expect(el.querySelector('.card-answer')!.textContent).toBe('______')
    })
})
