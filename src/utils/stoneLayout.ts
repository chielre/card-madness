import { clamp } from '@/utils/math'

// All sizes are in stone units; the CSS variable --u turns them into pixels.
export const STONE_RADIUS = 390
const HUB_RADIUS = 125
const RIM = 14
const CARD_RATIO = 0.6
const SLOT_GAP = 10
const SEAT_GAP = 14
const FRONT_CARD_WIDTH = 126
const SIDE_CARD_WIDTH = 112
const MIN_CARD_WIDTH = 24
const COMFORTABLE_CARD_WIDTH = 84
const FULL_TURN = 360
// Room behind the standing black card, given up when the table gets crowded.
const BACK_GAP = 56

export type Seat = { angle: number; distance: number; cardWidth: number }

const seatSpace = (cardWidth: number, cards: number) => {
    const width = cards * cardWidth + (cards - 1) * SLOT_GAP
    const height = cardWidth / CARD_RATIO
    const outer = Math.sqrt((STONE_RADIUS - RIM) ** 2 - (width / 2) ** 2)
    const inner = outer - height
    const span = (2 * Math.atan((width / 2 + SEAT_GAP / 2) / inner) * 180) / Math.PI
    return { inner, span, distance: outer - height / 2, fits: inner >= HUB_RADIUS + 6 }
}

const largestCard = (cards: number, max: number, seats: number, room: number) => {
    for (let width = max; width > MIN_CARD_WIDTH; width -= 1) {
        const { fits, span } = seatSpace(width, cards)
        if (fits && span * seats <= room) return width
    }
    return MIN_CARD_WIDTH
}

/** The first seat lies in front of the player; angles are in degrees, clockwise from there. */
export function layoutSeats(count: number, cards: number): Seat[] {
    if (count < 1) return []
    const frontWidth = largestCard(cards, FRONT_CARD_WIDTH, 1, FULL_TURN)
    const front = seatSpace(frontWidth, cards)
    const others = count - 1
    const sideMax = Math.min(frontWidth, SIDE_CARD_WIDTH)
    const roomiest = FULL_TURN - front.span

    const right = Math.ceil(others / 2)

    let backGap = BACK_GAP
    let sideWidth = largestCard(cards, sideMax, 2 * right, roomiest - backGap)
    if (sideWidth < Math.min(sideMax, COMFORTABLE_CARD_WIDTH)) {
        backGap = 0
        sideWidth = largestCard(cards, sideMax, 2 * right, roomiest)
    }

    const { distance } = seatSpace(sideWidth, cards)
    const arc = (roomiest - backGap) / 2
    const side = (seats: number, sign: 1 | -1): Seat[] => Array.from({ length: seats }, (_, i) => ({
        angle: sign * (front.span / 2 + (arc * (i + 0.5)) / seats),
        distance,
        cardWidth: sideWidth,
    }))
    return [
        { angle: 0, distance: front.distance, cardWidth: frontWidth },
        ...side(right, -1),
        ...side(others - right, 1).reverse(),
    ]
}

const HAND_CARD = { width: 150, height: 225 }
const HEADER_HEIGHT = 158
const PLAYER_STRIP_HEIGHT = 48
export const LIST_WIDTH = 300
const LIST_ROW_HEIGHT = 53
const LIST_TOP = 120
const BLACK_CARD_HEIGHT = 300
const BLACK_CARD_SCALE = 0.85
const ABOVE_CENTER = BLACK_CARD_HEIGHT * BLACK_CARD_SCALE + 24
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
        byHeight * BLACK_CARD_SCALE < readable ? (available - BLACK_CARD_HEIGHT * readable) / (BELOW_CENTER + 24) : byHeight,
        across / (2 * STONE_RADIUS),
    ), 0.25, 1.6)
    const blackCard = Math.max(readable, u * BLACK_CARD_SCALE)
    const above = blackCard * BLACK_CARD_HEIGHT + 24 * u
    const spare = Math.max(0, available - above - BELOW_CENTER * u)
    const cardWidth = HAND_CARD.width * hand + 4
    const overlap = handSize > 1 ? Math.max(0, (handSize * cardWidth - (width - 16)) / (handSize - 1)) : 0
    const list = Math.min(ui, (height - LIST_TOP * ui - 16) / (players * LIST_ROW_HEIGHT + 32))
    return { ui, list, hand, u, blackCard, stoneY: top + spare / 2 + above, handOverlap: overlap, handSink }
}

const REVEAL_GAP = 18
export const REVEAL_CARD_GAP = 6
const REVEAL_MAX_CARD_WIDTH = 190

/** The number of columns that gives the largest cards for `count` sets of `cards` cards. */
export function layoutReveal(count: number, cards: number, width: number, height: number) {
    let best = { cols: 1, cardWidth: 0 }
    for (let cols = 1; cols <= Math.max(1, count); cols += 1) {
        const rows = Math.ceil(count / cols)
        const byWidth = (width / cols - REVEAL_GAP - (cards - 1) * REVEAL_CARD_GAP) / cards
        const byHeight = (height / rows - REVEAL_GAP) * CARD_RATIO
        const cardWidth = Math.floor(Math.min(byWidth, byHeight, REVEAL_MAX_CARD_WIDTH))
        if (cardWidth > best.cardWidth) best = { cols, cardWidth }
    }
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
