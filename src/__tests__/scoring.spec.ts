import { describe, expect, it } from 'vitest'
import { getRoundPointDelta, type RoundScoringInput } from '@/utils/scoring'

const base: RoundScoringInput = {
    winnerId: 'w', czarId: 'c', autoPicked: false, ratingResolved: false, ratingBonus: 2,
    points: { czarPicked: 5, czarSelect: 1 },
}

describe('getRoundPointDelta', () => {
    it('manual pick: winner +5, czar +1, others 0', () => {
        expect(getRoundPointDelta('w', base)).toBe(5)
        expect(getRoundPointDelta('c', base)).toBe(1)
        expect(getRoundPointDelta('x', base)).toBe(0)
    })
    it('adds the rating bonus to the czar once resolved', () => {
        expect(getRoundPointDelta('c', { ...base, ratingResolved: true })).toBe(3)
        expect(getRoundPointDelta('c', { ...base, ratingResolved: true, ratingBonus: 0 })).toBe(1)
    })
    it('auto pick (czar timeout): winner still +5, czar nothing', () => {
        const auto = { ...base, autoPicked: true, ratingResolved: true }
        expect(getRoundPointDelta('w', auto)).toBe(5)
        expect(getRoundPointDelta('c', auto)).toBe(0)
    })
    it('no winner and server point values', () => {
        expect(getRoundPointDelta('w', { ...base, winnerId: null })).toBe(0)
        expect(getRoundPointDelta('w', { ...base, points: { czarPicked: 7, czarSelect: 3 } })).toBe(7)
        expect(getRoundPointDelta('c', { ...base, points: { czarPicked: 7, czarSelect: 3 } })).toBe(3)
    })
})
