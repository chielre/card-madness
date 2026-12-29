import { describe, expect, it } from 'vitest'
import { sortByPoints } from '@/utils/players'

describe('sortByPoints', () => {
    it('sorts by points desc, then name asc, without mutating', () => {
        const list = [
            { name: 'bob', points: 2 },
            { name: 'Ann', points: 5 },
            { name: 'al', points: 2 },
            { name: 'zed' },
        ]
        const copy = [...list]
        expect(sortByPoints(list).map((p) => p.name)).toEqual(['Ann', 'al', 'bob', 'zed'])
        expect(list).toEqual(copy)
    })
    it('accepts a custom points getter', () => {
        const list = [{ name: 'a', newPoints: 1 }, { name: 'b', newPoints: 3 }]
        expect(sortByPoints(list, (e) => e.newPoints).map((p) => p.name)).toEqual(['b', 'a'])
    })
})
