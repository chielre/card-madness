import { clamp, clamp01 } from '@/utils/math'

export type CardFall = {
    x: number
    y: number
    z: number
    sweepWidth: number
    sweepSeconds: number
    direction: 1 | -1
    fallSpeed: number
    flipAt: number
    flipSeconds: number
    startAngle: number
    // How much faster the card falls halfway a sweep (gravity) than at its ends (hanging on the air). 0 = constant speed.
    gravitySwing: number
    depthSweep: number
    lean: number
    leanSwing: number
    turn: number
    bank: number
    restBank: number
}

export type CardPose = { x: number; y: number; z: number; pitch: number; yaw: number; bank: number }

const between = (min: number, max: number, random: () => number) => min + (max - min) * random()
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

export function createCardFall(
    start: { x: number; y: number; z: number; sweepWidth: number; distance: number },
    random = Math.random,
): CardFall {
    const fallSpeed = between(92, 128, random)
    return {
        x: start.x,
        y: start.y,
        z: start.z,
        sweepWidth: start.sweepWidth * between(0.65, 1, random),
        sweepSeconds: between(6, 9, random),
        direction: random() < 0.5 ? -1 : 1,
        fallSpeed,
        flipAt: (start.distance / fallSpeed) * between(0.3, 0.55, random),
        flipSeconds: between(2.4, 3.4, random),
        startAngle: between(0, Math.PI * 2, random),
        gravitySwing: between(0.5, 0.7, random),
        depthSweep: between(70, 190, random),
        lean: between(10, 20, random),
        leanSwing: between(5, 11, random),
        turn: between(7, 18, random),
        bank: between(4, 11, random),
        restBank: between(-5, 5, random),
    }
}

// Every angle follows from the position in the same sweep, so the card moves as one and never wobbles on its own. In degrees.
export function cardPoseAt(fall: CardFall, seconds: number): CardPose {
    const speed = (Math.PI * 2) / fall.sweepSeconds
    const angle = fall.startAngle + seconds * speed
    const hang = (fall.gravitySwing / (2 * speed)) * (Math.sin(angle * 2) - Math.sin(fall.startAngle * 2))
    const sideways = Math.cos(angle) * fall.direction
    const flip = smooth(clamp01((seconds - fall.flipAt) / fall.flipSeconds))

    return {
        x: fall.x + Math.sin(angle) * fall.direction * fall.sweepWidth,
        y: fall.y + fall.fallSpeed * (seconds + hang),
        z: fall.z + sideways * fall.depthSweep,
        pitch: fall.lean - fall.leanSwing * Math.cos(angle * 2),
        yaw: sideways * fall.turn + flip * 360 * fall.direction,
        bank: fall.restBank + sideways * fall.bank,
    }
}

type Spring = { value: number; velocity: number; target: number }

export type CardNudge = Record<'x' | 'y' | 'pitch' | 'yaw' | 'lift' | 'flip', Spring>

const PUSH_RADIUS = 260
const PUSH_DISTANCE = 55
const PUSH_TILT = 14
const LIFT = 280
const PUSH_SPEED = 3.5
const GUST_SPEED = 3

const spring = (): Spring => ({ value: 0, velocity: 0, target: 0 })

export function createCardNudge(): CardNudge {
    return { x: spring(), y: spring(), pitch: spring(), yaw: spring(), lift: spring(), flip: spring() }
}

// Air pushed aside by the cursor. dx/dy: from the cursor to the middle of the card, null when there is no cursor.
export function pushCard(nudge: CardNudge, offset: { dx: number; dy: number } | null) {
    const distance = offset ? Math.hypot(offset.dx, offset.dy) : Infinity
    const strength = smooth(clamp01(1 - distance / PUSH_RADIUS))
    const dx = offset ? offset.dx / PUSH_RADIUS : 0
    const dy = offset ? offset.dy / PUSH_RADIUS : 0
    // Grows from the middle, so the push does not flip sides abruptly when the cursor crosses the card.
    nudge.x.target = clamp(dx * 3, -1, 1) * strength * PUSH_DISTANCE
    nudge.y.target = clamp(dy * 3, -1, 1) * strength * PUSH_DISTANCE * 0.6
    nudge.yaw.target = clamp(dx * 3, -1, 1) * strength * PUSH_TILT
    nudge.pitch.target = clamp(-dy * 3, -1, 1) * strength * PUSH_TILT
}

// Turns the same way as the card's own flip, otherwise the two would cancel each other out.
export function gustCard(nudge: CardNudge, direction: CardFall['direction']) {
    nudge.lift.target -= LIFT
    nudge.flip.target += 360 * direction
}

// Critically damped: it eases in and out and never bounces.
function stepSpring(s: Spring, speed: number, dt: number) {
    s.velocity += (speed * speed * (s.target - s.value) - 2 * speed * s.velocity) * dt
    s.value += s.velocity * dt
}

export function stepCardNudge(nudge: CardNudge, seconds: number) {
    const dt = Math.min(seconds, 1 / 20)
    for (const key of ['x', 'y', 'pitch', 'yaw'] as const) stepSpring(nudge[key], PUSH_SPEED, dt)
    for (const key of ['lift', 'flip'] as const) stepSpring(nudge[key], GUST_SPEED, dt)
}

export function applyCardNudge(pose: CardPose, nudge: CardNudge): CardPose {
    return {
        ...pose,
        x: pose.x + nudge.x.value,
        y: pose.y + nudge.y.value + nudge.lift.value,
        pitch: pose.pitch + nudge.pitch.value,
        yaw: pose.yaw + nudge.yaw.value + nudge.flip.value,
    }
}
