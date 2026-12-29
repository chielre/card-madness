import { clamp } from '@/utils/math'

// All sizes are in stone units; the CSS variable --u turns them into pixels.
export const STONE_RADIUS = 390
export const STONE_TILT = 50
export const PERSPECTIVE = 2200
export const CARD_RATIO = 0.6
export const SLOT_GAP = 14
export const RECESS_DEPTH = 11
export const HUB_HEIGHT = 34
/** Where the black card comes out: its height above the stone and its distance in front of the centre. */
export const SLOT_HEIGHT = 47
export const SLOT_Y = 30
const HUB_RADIUS = 125
const MAX_HUB_RADIUS = 180
const HUB_MARGIN = 20
const RIM = 26
const SEAT_GAP = 26
const MAX_CARD_WIDTH = 122
const MIN_CARD_WIDTH = 18
const FULL_TURN = 360
// With fewer players the stone keeps this many empty parts, so the cards don't end up in huge slices.
const MIN_SIDE_PARTS = { single: 3, several: 2 }
// The own recess may take this much of the card size of the others at a crowded table.
const CROWDED_SHARE = 0.8

export type Seat = { angle: number; distance: number; cardWidth: number }
export type StoneLayout = { seats: Seat[]; grooves: number[]; hubRadius: number }

const degrees = (radians: number) => (radians * 180) / Math.PI

const seatSpace = (cardWidth: number, cards: number, hubRadius: number) => {
    const width = cards * cardWidth + (cards - 1) * SLOT_GAP
    const height = cardWidth / CARD_RATIO
    const outer = Math.sqrt((STONE_RADIUS - RIM) ** 2 - (width / 2) ** 2)
    const inner = outer - height
    return { span: 2 * degrees(Math.atan((width / 2 + SEAT_GAP / 2) / inner)), distance: outer - height / 2, fits: inner >= hubRadius + HUB_MARGIN }
}

/**
 * Divides the stone in parts with a groove between them. The first seat lies in front of the player; angles are in
 * degrees, clockwise from there. Nobody sits straight behind the black card, which is `blackCardWidth` units wide.
 */
export function layoutStone(count: number, cards: number, blackCardWidth = 170): StoneLayout {
    const hubRadius = clamp(blackCardWidth / 2 + 28, HUB_RADIUS, MAX_HUB_RADIUS)
    const others = Math.max(0, count - 1)
    const perSide = Math.max(Math.ceil(others / 2), cards > 1 ? MIN_SIDE_PARTS.several : MIN_SIDE_PARTS.single)

    const largest = (room: number) => {
        for (let width = MAX_CARD_WIDTH; width > MIN_CARD_WIDTH; width -= 1) {
            const { fits, span } = seatSpace(width, cards, hubRadius)
            if (fits && span <= room) return width
        }
        return MIN_CARD_WIDTH
    }
    const hidden = degrees(Math.asin(Math.min(0.75, blackCardWidth / 2 / 265)))
    const sidePart = (front: number) => Math.min((FULL_TURN - front) / (2 * perSide), (FULL_TURN / 2 - hidden - front / 2) / (perSide - 0.5))

    let front = Math.min(FULL_TURN / (2 * perSide + 1), (FULL_TURN / 2 - hidden) / perSide)
    let cardWidth = largest(front)
    let frontWidth = cardWidth
    const smallest = Math.max(MIN_CARD_WIDTH, cardWidth * CROWDED_SHARE)
    for (let width = cardWidth + 1; width <= MAX_CARD_WIDTH; width += 1) {
        const { fits, span } = seatSpace(width, cards, hubRadius)
        if (!fits || span <= front) continue
        const side = largest(sidePart(span))
        if (side < smallest) break
        front = span
        frontWidth = width
        cardWidth = side
    }

    const part = sidePart(front)
    const { distance } = seatSpace(cardWidth, cards, hubRadius)
    const angles = (seats: number) => {
        const usable = seats < perSide ? perSide - 1 : perSide
        return Array.from({ length: seats }, (_, i) => front / 2 + part * (Math.floor(((i + 0.5) * usable) / seats) + 0.5))
    }
    const right = angles(Math.ceil(others / 2)).map((angle) => -angle)
    const left = angles(Math.floor(others / 2)).reverse()
    const seats = [
        { angle: 0, distance: seatSpace(frontWidth, cards, hubRadius).distance, cardWidth: frontWidth },
        ...[...right, ...left].map((angle) => ({ angle, distance, cardWidth })),
    ].slice(0, count)

    const back = FULL_TURN - front - 2 * perSide * part
    const backParts = Math.max(1, Math.round(back / part))
    const edges = Array.from({ length: perSide + 1 }, (_, i) => front / 2 + part * i)
    const grooves = [
        ...edges,
        ...(back > 1 ? edges.map((angle) => -angle) : edges.slice(0, -1).map((angle) => -angle)),
        ...Array.from({ length: backParts - 1 }, (_, i) => edges[perSide] + (back * (i + 1)) / backParts),
    ]
    return { seats, grooves, hubRadius }
}

const HAND_CARD = { width: 150, height: 225 }
const HEADER_HEIGHT = 158
const PLAYER_STRIP_HEIGHT = 48
export const LIST_WIDTH = 300
const LIST_SCALE = 0.8
const MIN_LIST_SCALE = 0.6
const LIST_ROW_HEIGHT = 53
const LIST_TOP = 120
const BLACK_CARD_HEIGHT = 300
const BLACK_CARD_SCALE = 0.85
const ABOVE_CENTER = BLACK_CARD_HEIGHT * BLACK_CARD_SCALE + 38
const BELOW_CENTER = 340
const HAND_PADDING = 14
// On a phone on its side only the top of the hand shows, where the text is.
const SHORT_HEIGHT = 520
const SHORT_HAND_SINK = 0.45
// Same condition as the portrait media query in base.css.
export const isNarrow = (width: number, height: number) => width < 768 && height >= width

export function boardScale(width: number, height: number, handSize: number, players = 0) {
    const narrow = isNarrow(width, height)
    const ui = clamp(Math.min(height / 950, width / (narrow ? 640 : 1200)), 0.42, 1.25)
    const hand = clamp(Math.min(height / 950, width / 900), 0.55, 1.25)
    const handSink = height < SHORT_HEIGHT ? HAND_CARD.height * hand * SHORT_HAND_SINK : 0
    const top = HEADER_HEIGHT * ui + (narrow ? PLAYER_STRIP_HEIGHT : 0)
    const available = height - top - HAND_CARD.height * hand - HAND_PADDING + handSink
    const across = narrow ? width - 12 : width - 2 * LIST_WIDTH * ui
    const readable = clamp(height / 950, 0.38, 0.72)
    const byHeight = available / (ABOVE_CENTER + BELOW_CENTER)
    const u = clamp(Math.min(
        byHeight * BLACK_CARD_SCALE < readable ? (available - BLACK_CARD_HEIGHT * readable) / (BELOW_CENTER + 38) : byHeight,
        across / (2 * STONE_RADIUS),
    ), 0.25, 1.6)
    const blackCard = Math.max(readable, u * BLACK_CARD_SCALE)
    const above = blackCard * BLACK_CARD_HEIGHT + 38 * u
    const spare = Math.max(0, available - above - BELOW_CENTER * u)
    const cardWidth = HAND_CARD.width * hand + 4
    const overlap = handSize > 1 ? Math.max(0, (handSize * cardWidth - (width - 16)) / (handSize - 1)) : 0
    const handWidth = handSize * cardWidth - (handSize - 1) * overlap
    const handBesideList = narrow || (width - handWidth) / 2 > LIST_WIDTH * ui
    const listBottom = height - 16 - (handBesideList ? 0 : HAND_CARD.height * hand + HAND_PADDING - handSink)
    const list = Math.min(Math.max(ui * LIST_SCALE, Math.min(ui, MIN_LIST_SCALE)), (listBottom - LIST_TOP * ui) / (players * LIST_ROW_HEIGHT + 32))
    const listY = (LIST_TOP * ui + listBottom) / 2
    return { ui, list, listY, hand, u, blackCard, stoneY: top + spare / 2 + above, handOverlap: overlap, handSink }
}

const REVEAL_GAP = 18
export const REVEAL_CARD_GAP = 6
const REVEAL_MAX_CARD_WIDTH = 190
const REVEAL_READABLE_WIDTH = 110
const REVEAL_MAX_SHRINK = 0.75

/** Puts `count` sets of `cards` cards next to each other; another row only comes when the cards get too small. */
export function layoutReveal(count: number, cards: number, width: number, height: number) {
    const options = Array.from({ length: Math.max(1, count) }, (_, i) => {
        const cols = Math.ceil(Math.max(1, count) / (i + 1))
        const rows = Math.ceil(Math.max(1, count) / cols)
        const byWidth = (width / cols - REVEAL_GAP - (cards - 1) * REVEAL_CARD_GAP) / cards
        const byHeight = (height / rows - REVEAL_GAP) * CARD_RATIO
        return { cols, cardWidth: Math.max(0, Math.floor(Math.min(byWidth, byHeight, REVEAL_MAX_CARD_WIDTH))) }
    })
    const largest = Math.max(...options.map(({ cardWidth }) => cardWidth))
    const best = options.find(({ cardWidth }) => cardWidth >= Math.min(REVEAL_READABLE_WIDTH, largest * REVEAL_MAX_SHRINK))!
    const setWidth = cards * best.cardWidth + (cards - 1) * REVEAL_CARD_GAP
    return { ...best, gap: REVEAL_GAP, setWidth, rowWidth: best.cols * (setWidth + REVEAL_GAP) }
}

type Rect = { left: number; top: number; width: number; height: number }
type Point = { x: number; y: number }

// Screens lay the sets out differently, so the shared cursor is "which set, and where on it" instead of a place on the screen.
export function toSharedCursor({ x, y }: Point, sets: Rect[]): Point | null {
    let best: { index: number; distance: number } | null = null
    sets.forEach((rect, index) => {
        const dx = Math.max(rect.left - x, 0, x - rect.left - rect.width)
        const dy = Math.max(rect.top - y, 0, y - rect.top - rect.height)
        const distance = dx * dx + dy * dy
        if (!best || distance < best.distance) best = { index, distance }
    })
    if (!best) return null
    const { index } = best as { index: number }
    const rect = sets[index]
    return {
        x: (index + clamp((x - rect.left) / rect.width, 0.001, 0.999)) / sets.length,
        y: clamp((y - rect.top) / rect.height, 0, 1),
    }
}

export function fromSharedCursor(point: Point, sets: Rect[]): Point | null {
    if (!sets.length) return null
    const position = clamp(point.x, 0, 0.9999) * sets.length
    const rect = sets[Math.floor(position)]
    return { x: rect.left + (position % 1) * rect.width, y: rect.top + clamp(point.y, 0, 1) * rect.height }
}
