import { describe, expect, it } from 'vitest'
import { STONE_RADIUS, boardScale, fromSharedCursor, layoutReveal, layoutSeats, toSharedCursor } from '@/utils/stoneLayout'

type Point = [number, number]

const corners = (angle: number, distance: number, width: number, height: number): Point[] => {
    const a = (angle * Math.PI) / 180
    return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as Point[]).map(([sx, sy]) => {
        const x = (sx * width) / 2
        const y = distance + (sy * height) / 2
        return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
    })
}

const overlap = (a: Point[], b: Point[]) => [a, b].every((shape) => shape.every((p, i) => {
    const q = shape[(i + 1) % shape.length]
    const project = ([x, y]: Point) => x * (q[1] - p[1]) - y * (q[0] - p[0])
    const pa = a.map(project)
    const pb = b.map(project)
    return Math.max(...pa) > Math.min(...pb) + 0.01 && Math.max(...pb) > Math.min(...pa) + 0.01
}))

describe('layoutSeats', () => {
    for (const cards of [1, 2, 3]) {
        it(`keeps the recesses apart and on the stone with ${cards} card(s) each`, () => {
            for (let count = 1; count <= 15; count += 1) {
                const shapes = layoutSeats(count, cards).map(({ angle, distance, cardWidth }) =>
                    corners(angle, distance, cards * cardWidth + (cards - 1) * 10, cardWidth / 0.6))
                expect(shapes).toHaveLength(count)
                shapes.forEach((shape, i) => {
                    shape.forEach(([x, y]) => expect(Math.hypot(x, y)).toBeLessThanOrEqual(STONE_RADIUS))
                    shapes.slice(i + 1).forEach((other, j) => expect(overlap(shape, other), `${count} seats: ${i} and ${i + 1 + j}`).toBe(false))
                })
            }
        })
    }

    it('puts the first seat in front', () => {
        expect(layoutSeats(5, 1)[0].angle).toBe(0)
        expect(layoutSeats(0, 1)).toEqual([])
    })
})

describe('boardScale', () => {
    it.each([[1920, 950], [1366, 650], [1280, 600], [1024, 768], [820, 1180], [390, 844], [844, 390], [740, 360]])('fits between the header and the hand on %ix%i', (width, height) => {
        const { u, ui, hand, blackCard, stoneY } = boardScale(width, height, 5, 8)
        expect(stoneY - blackCard * 300).toBeGreaterThanOrEqual(150 * ui)
        expect(stoneY + 340 * u).toBeLessThanOrEqual(height - 225 * hand * (height < 520 ? 0.55 : 1) + 1)
        expect(2 * STONE_RADIUS * u).toBeLessThanOrEqual(width)
    })
})

describe('layoutReveal', () => {
    it('fits every set in the area', () => {
        for (const cards of [1, 2, 3]) {
            for (let count = 1; count <= 14; count += 1) {
                const { cols, cardWidth, gap, rowWidth } = layoutReveal(count, cards, 1000, 400)
                expect(rowWidth).toBeLessThanOrEqual(1000)
                expect(Math.ceil(count / cols) * (cardWidth / 0.6 + gap)).toBeLessThanOrEqual(401)
            }
        }
    })
})

describe('shared cursor', () => {
    const wide = [0, 1, 2, 3].map((i) => ({ left: i * 120, top: 500, width: 100, height: 160 }))
    const tall = [0, 1, 2, 3].map((i) => ({ left: (i % 2) * 90, top: 300 + Math.floor(i / 2) * 130, width: 80, height: 120 }))

    it('points at the same spot of the same set on another screen', () => {
        const shared = toSharedCursor({ x: 2 * 120 + 25, y: 540 }, wide)!
        const point = fromSharedCursor(shared, tall)!
        expect(point.x).toBeCloseTo(20)
        expect(point.y).toBeCloseTo(430 + 30)
    })

    it('has nowhere to point without sets', () => {
        expect(toSharedCursor({ x: 1, y: 1 }, [])).toBeNull()
        expect(fromSharedCursor({ x: 0.5, y: 0.5 }, [])).toBeNull()
    })
})
