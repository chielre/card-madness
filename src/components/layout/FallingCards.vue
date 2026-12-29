<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import gsap from 'gsap'
import { hydrateCardText } from '@/utils/cards'
import {
    applyCardNudge, cardPoseAt, createCardFall, createCardNudge, gustCard, pushCard, stepCardNudge,
    type CardFall, type CardNudge, type CardPose,
} from '@/utils/cardFall'
import { prefersReducedMotion } from '@/utils/gsap'

type CardColor = 'black' | 'white'
type FallingCard = { id: number; color: CardColor; textKey: string; depth: number; side: number; time: number }

const CARD_WIDTH = 170
const CARD_HEIGHT = 255
const PERSPECTIVE = 2000
// Half the width of the logo and buttons plus some air. Cards glide beside it, so their text stays visible.
const CENTER_CLEARANCE = 170
const MAX_SWEEP = 230
const THIRD_CARD_DELAY = 3.5
const TEXT_COUNTS: Record<CardColor, number> = { black: 8, white: 8 }
// At least two: colors alternate, so every group has a black and a white card.
const GROUP_SIZES = [2, 2, 3]
// Beside the logo and buttons, so the text stays visible. The third card needs a wide screen.
const SIDE_LANES = [-0.95, 0.95]
const OUTER_LANES = [-1.6, 1.6]
const THIRD_CARD_MIN_WIDTH = 1600

const cards = ref<FallingCard[]>([])
const cardEls = new Map<number, HTMLElement>()
const falls = new Map<number, CardFall>()
const nudges = new Map<number, CardNudge>()
const poses = new Map<number, CardPose>()
let cursor: { x: number; y: number } | null = null
const decks: Record<CardColor, number[]> = { black: [], white: [] }
let nextId = 0
let nextColor: CardColor = 'black'
let nextGroup: gsap.core.Tween | null = null

const setCardEl = (id: number, el: unknown) => {
    if (el) cardEls.set(id, el as HTMLElement)
    else cardEls.delete(id)
}

const drawTextKey = (color: CardColor) => {
    if (!decks[color].length) {
        decks[color] = gsap.utils.shuffle(Array.from({ length: TEXT_COUNTS[color] }, (_, i) => i + 1))
    }
    return `home_falling_${color}_${decks[color].pop()}`
}

const createCard = (side: number, delay: number): FallingCard => {
    const color = nextColor
    nextColor = color === 'black' ? 'white' : 'black'
    return {
        id: nextId++,
        color,
        textKey: drawTextKey(color),
        depth: gsap.utils.random(-800, -100),
        side,
        time: -delay,
    }
}

const perspectiveScale = (z: number) => PERSPECTIVE / (PERSPECTIVE - z)

const render = (card: FallingCard, pose: CardPose) => {
    const el = cardEls.get(card.id)
    if (!el) return
    gsap.set(el, {
        x: pose.x,
        y: pose.y,
        z: pose.z,
        rotation: pose.bank,
        rotationX: pose.pitch,
        rotationY: pose.yaw,
        autoAlpha: 1,
    })
}

const hasLeftScreen = (pose: CardPose) => {
    const middle = window.innerHeight / 2
    return (pose.y - middle) * perspectiveScale(pose.z) > middle + CARD_HEIGHT * 0.2
}

const screenBox = (pose: CardPose) => {
    const scale = perspectiveScale(pose.z)
    const middleX = window.innerWidth / 2
    const middleY = window.innerHeight / 2
    return {
        x: middleX + (pose.x + CARD_WIDTH / 2 - middleX) * scale,
        y: middleY + (pose.y + CARD_HEIGHT / 2 - middleY) * scale,
        halfWidth: (CARD_WIDTH / 2) * scale,
        halfHeight: (CARD_HEIGHT / 2) * scale,
    }
}

const findCardAt = (x: number, y: number) => {
    const hits = cards.value.filter((card) => {
        const pose = falls.has(card.id) && poses.get(card.id)
        if (!pose) return false
        const box = screenBox(pose)
        return Math.abs(x - box.x) < box.halfWidth && Math.abs(y - box.y) < box.halfHeight
    })
    return hits.sort((a, b) => b.depth - a.depth)[0]
}

// The cards lie behind the page, so they never receive pointer events themselves.
const isOnBackground = (event: PointerEvent) => {
    const target = event.target as Element | null
    return !!target?.closest?.('.page-main') && !target.closest('button, a, input')
}

const setHandCursor = (visible: boolean) => {
    document.documentElement.style.cursor = visible ? 'pointer' : ''
}

const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    cursor = isOnBackground(event) ? { x: event.clientX, y: event.clientY } : null
}

const onPointerLeave = () => {
    cursor = null
}

const onPointerDown = (event: PointerEvent) => {
    if (!isOnBackground(event)) return
    const card = findCardAt(event.clientX, event.clientY)
    const fall = card && falls.get(card.id)
    const nudge = card && nudges.get(card.id)
    if (fall && nudge) gustCard(nudge, fall.direction)
}

const createFall = (card: FallingCard) => {
    const scale = perspectiveScale(card.depth)
    const middle = window.innerHeight / 2
    const sideWidth = Math.max(window.innerWidth / 2 - CENTER_CLEARANCE, 0)
    const freeSpace = (sideWidth - CARD_WIDTH * scale) / 2 - 35
    const laneX = window.innerWidth / 2 + card.side * (CENTER_CLEARANCE + sideWidth / 2)

    return createCardFall({
        x: window.innerWidth / 2 + (laneX - window.innerWidth / 2) / scale - CARD_WIDTH / 2,
        y: middle - (middle + CARD_HEIGHT) / scale - CARD_HEIGHT / 2,
        z: card.depth,
        sweepWidth: gsap.utils.clamp(20, MAX_SWEEP, freeSpace) / scale,
        distance: (window.innerHeight + CARD_HEIGHT) / scale,
    })
}

const dropGroup = async () => {
    const [first, second] = gsap.utils.shuffle([-1, 1])
    const group = [createCard(first, 0), createCard(second, gsap.utils.random(0.3, 1))]
    if (gsap.utils.random(GROUP_SIZES) === 3) group.push(createCard(first, THIRD_CARD_DELAY))
    cards.value = group
    await nextTick()
    for (const card of group) {
        falls.set(card.id, createFall(card))
        nudges.set(card.id, createCardNudge())
    }
}

const scheduleGroup = (minDelay: number, maxDelay: number) => {
    nextGroup = gsap.delayedCall(gsap.utils.random(minDelay, maxDelay), dropGroup)
}

const tick = (_time: number, deltaMs: number) => {
    if (!falls.size) return

    for (const card of cards.value) {
        const fall = falls.get(card.id)
        const nudge = nudges.get(card.id)
        if (!fall || !nudge) continue
        card.time += deltaMs / 1000
        if (card.time < 0) continue

        const previous = poses.get(card.id)
        const box = cursor && previous ? screenBox(previous) : null
        pushCard(nudge, cursor && box ? { dx: box.x - cursor.x, dy: box.y - cursor.y } : null)
        stepCardNudge(nudge, deltaMs / 1000)

        const pose = applyCardNudge(cardPoseAt(fall, card.time), nudge)
        poses.set(card.id, pose)
        render(card, pose)
        if (hasLeftScreen(pose)) falls.delete(card.id)
    }

    setHandCursor(!!cursor && !!findCardAt(cursor.x, cursor.y))

    if (!falls.size) {
        cards.value = []
        nudges.clear()
        poses.clear()
        scheduleGroup(1.5, 4)
    }
}

onMounted(() => {
    if (prefersReducedMotion()) return
    gsap.ticker.add(tick)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    document.documentElement.addEventListener('pointerleave', onPointerLeave)
    scheduleGroup(0.5, 2)
})

onBeforeUnmount(() => {
    gsap.ticker.remove(tick)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerdown', onPointerDown)
    document.documentElement.removeEventListener('pointerleave', onPointerLeave)
    setHandCursor(false)
    nextGroup?.kill()
    falls.clear()
})
</script>

<template>
    <div aria-hidden="true" class="fixed inset-0 -z-1 overflow-hidden pointer-events-none" :style="{ perspective: `${PERSPECTIVE}px` }" data-page-fixed>
        <div
            v-for="card in cards"
            :key="card.id"
            :ref="(el) => setCardEl(card.id, el)"
            class="absolute top-0 left-0 invisible transform-3d will-change-transform"
            :style="{ width: `${CARD_WIDTH}px`, height: `${CARD_HEIGHT}px`, zIndex: Math.round(card.depth) + 1000 }"
        >
            <div
                class="madness-card falling-card-face"
                :class="`card-${card.color}`"
                v-html="hydrateCardText($t(card.textKey))"
            ></div>
            <div class="madness-card card-back falling-card-face rotate-y-180" :class="`card-${card.color}`"></div>
        </div>
    </div>
</template>
