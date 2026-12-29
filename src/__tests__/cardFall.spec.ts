import { describe, expect, it } from 'vitest'
import { applyCardNudge, cardPoseAt, createCardFall, createCardNudge, gustCard, pushCard, stepCardNudge } from '@/utils/cardFall'

const seeded = (seed: number) => () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
}

const FPS = 60
const DISTANCE = 1300

const simulate = (seed: number) => {
    const fall = createCardFall({ x: 0, y: 0, z: 0, sweepWidth: 150, distance: DISTANCE }, seeded(seed))
    const poses = []
    for (let i = 0; i < 3000; i += 1) {
        const pose = cardPoseAt(fall, i / FPS)
        if (pose.y > DISTANCE) break
        poses.push(pose)
    }
    return poses
}

const cos = (degrees: number) => Math.cos((degrees * Math.PI) / 180)

describe('cardFall', () => {
    const runs = Array.from({ length: 40 }, (_, i) => simulate(1000 + i * 77))

    it('keeps the text readable at least 80% of the time and shows the back once', () => {
        for (const run of runs) {
            const facing = run.map((p) => cos(p.pitch) * cos(p.yaw))
            expect(facing.filter((f) => f > 0.6).length / run.length).toBeGreaterThan(0.8)
            const timesTurnedToBack = facing.filter((f, i) => i > 0 && f < 0 && facing[i - 1] >= 0).length
            expect(timesTurnedToBack).toBe(1)
        }
    })

    it('keeps falling: fast halfway a sweep, slow at its ends', () => {
        for (const run of runs) {
            const speeds = run.slice(1).map((p, i) => (p.y - run[i].y) * FPS)
            expect(Math.min(...speeds)).toBeGreaterThan(0)
            expect(Math.max(...speeds)).toBeGreaterThan(Math.min(...speeds) * 2.5)
        }
    })

    it('glides without wobbling: only a few direction changes per fall', () => {
        for (const run of runs) {
            const dx = run.slice(1).map((p, i) => Math.sign(p.x - run[i].x))
            expect(dx.filter((d, i) => i > 0 && d !== dx[i - 1]).length).toBeLessThanOrEqual(5)
        }
    })

    it('is pushed away from the cursor and drifts back without overshoot', () => {
        const nudge = createCardNudge()
        pushCard(nudge, { dx: 60, dy: 0 })
        for (let i = 0; i < 120; i += 1) stepCardNudge(nudge, 1 / FPS)
        expect(nudge.x.value).toBeGreaterThan(10)

        pushCard(nudge, null)
        for (let i = 0; i < 240; i += 1) {
            stepCardNudge(nudge, 1 / FPS)
            expect(nudge.x.value).toBeGreaterThan(-0.5)
        }
        expect(Math.abs(nudge.x.value)).toBeLessThan(1)
    })

    it('rises and makes one extra turn after a gust, also during its own flip', () => {
        for (let seed = 1; seed < 40; seed += 1) {
            const fall = createCardFall({ x: 0, y: 0, z: 0, sweepWidth: 150, distance: DISTANCE }, seeded(seed * 991))
            const nudge = createCardNudge()
            const start = fall.flipAt
            gustCard(nudge, fall.direction)
            const poses = Array.from({ length: 300 }, (_, i) => {
                stepCardNudge(nudge, 1 / FPS)
                return applyCardNudge(cardPoseAt(fall, start + i / FPS), nudge)
            })
            const highest = Math.min(...poses.map((p) => p.y))
            expect(highest).toBeLessThan(cardPoseAt(fall, start).y - 15)
            expect(Math.abs(poses.at(-1)!.yaw)).toBeGreaterThan(700)
        }
    })
})
