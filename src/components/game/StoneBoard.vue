<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import gsap from 'gsap'
import { useLobbyStore, type SelectedCardEntry } from '@/store/LobbyStore'
import { useAudioStore } from '@/store/AudioStore'
import { killTweensWithin, prefersReducedMotion } from '@/utils/gsap'
import { CARD_RATIO, HUB_HEIGHT, PERSPECTIVE, RECESS_DEPTH, SLOT_GAP, SLOT_HEIGHT, SLOT_Y, STONE_TILT, layoutStone, type Seat } from '@/utils/stoneLayout'
import type { StoneScene } from '@/three/stoneScene'

const props = defineProps<{
    isCardLocked: (playerId: string) => boolean
    unit: number
    blackCard: number
    dimmed: boolean
}>()

const GRIND_SECONDS = 5
const PRINT_STEPS = 7

const lobby = useLobbyStore()
const audio = useAudioStore()
const rootRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const printRef = ref<HTMLElement | null>(null)
const scene = shallowRef<StoneScene | null>(null)
const isGround = ref(false)

const answers = computed(() => lobby.blackCardAnswerCount)
const isTurning = ref(false)
const showsOwnSlot = computed(() => lobby.canPlayCard || isTurning.value)
const entries = computed(() => new Map((lobby.currentRound?.playerSelectedCards ?? []).map((entry) => [entry.playerId, entry])))

const seatedPlayers = computed(() => {
    const { players, currentRoundNumber } = lobby
    const own = players.findIndex(({ id }) => id === lobby.currentPlayerId)
    return [...players.slice(Math.max(0, own)), ...players.slice(0, Math.max(0, own))].filter((player) =>
        !lobby.isPlayerCzar(player.id)
        && (entries.value.has(player.id) || (Number(player.eligibleFromRound) || 1) <= Math.max(1, currentRoundNumber)))
})

const blackCardWidth = computed(() => (200 * props.blackCard) / props.unit)
const hasOwnSeat = computed(() => seatedPlayers.value.some(({ id }) => id === lobby.currentPlayerId))
/** The seat in front is always your own, so without one (as the czar) it stays plain stone. */
const layout = computed(() => {
    const free = hasOwnSeat.value ? 0 : 1
    const { seats, ...rest } = layoutStone(seatedPlayers.value.length + free, answers.value, blackCardWidth.value)
    return { ...rest, seats: seats.slice(free) }
})

const seatStyle = ({ angle, distance, cardWidth }: Seat) => ({
    '--seat-angle': `${angle}deg`,
    '--seat-distance': distance,
    '--seat-card': cardWidth,
})

const seats = computed(() => seatedPlayers.value.map(({ id, name }, i) => ({
    id, name, isOwn: id === lobby.currentPlayerId, cardWidth: layout.value.seats[i].cardWidth, style: seatStyle(layout.value.seats[i]), entry: entries.value.get(id) ?? null,
})))
const otherSeats = computed(() => seats.value.filter((seat) => !(seat.isOwn && showsOwnSlot.value)))
const ownSeatStyle = computed(() => seats.value.find((seat) => seat.isOwn)?.style ?? seatStyle(layoutStone(1, answers.value, blackCardWidth.value).seats[0]))

const cardCount = (entry: SelectedCardEntry) => entry.cards?.length || entry.cardCount || answers.value

const onCardPointerDown = (event: PointerEvent, playerId: string) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    if (event.pointerType !== 'mouse') event.preventDefault()
    if (!props.isCardLocked(playerId)) lobby.requestLockBoost(playerId)
}

const sceneLayout = computed(() => ({
    ...layout.value,
    people: seats.value.map(({ id, name, isOwn }) => ({ id, name: isOwn && showsOwnSlot.value ? '' : name })),
    cards: answers.value,
    cardWidth: blackCardWidth.value,
}))
const layoutKey = computed(() => JSON.stringify(sceneLayout.value))

const playedCards = computed(() => {
    const visible = lobby.phase === 'board' || (lobby.phase === 'czar' && !isGround.value)
    return new Map(visible ? otherSeats.value.flatMap(({ id, entry }) => (entry ? [[id, cardCount(entry)] as const] : [])) : [])
})

const syncCards = (animate: boolean) => scene.value?.setPlayed(playedCards.value, animate && !prefersReducedMotion())

watch(layoutKey, () => scene.value?.setLayout(sceneLayout.value))
watch(playedCards, () => syncCards(lobby.phase === 'board'))
watch(() => props.unit, (unit) => scene.value?.resize(unit))
watch(() => lobby.selectionLockBoostTick, () => {
    const playerId = lobby.lastSelectionLockBoost?.playerId
    if (playerId) scene.value?.nudge(playerId, 0.5)
})
watch(() => lobby.lockedPlayerIds, (ids, before) => ids.filter((id) => !before.includes(id)).forEach((id) => scene.value?.nudge(id)))

const state = ref<'loading' | 'ready' | 'flat'>('loading')
let isUnmounted = false
let markSceneLoaded = () => {}
const sceneLoaded = new Promise<void>((resolve) => { markSceneLoaded = resolve })

const loadScene = async () => {
    try {
        if (!canvasRef.value || !('WebGL2RenderingContext' in window)) throw new Error('No WebGL')
        const { createStoneScene } = await import('@/three/stoneScene')
        if (isUnmounted) return
        const created = await createStoneScene(canvasRef.value)
        if (isUnmounted) return created.dispose()
        created.resize(props.unit)
        created.setLayout(sceneLayout.value)
        scene.value = created
        syncCards(false)
        created.warmUp()
        state.value = 'ready'
    } catch (error) {
        state.value = 'flat'
        console.warn('[stone] 3D is not available, showing the flat board', error)
    }
}

onMounted(() => loadScene().finally(markSceneLoaded))

let printTl: gsap.core.Timeline | null = null

const showPrinted = (progress: number) => {
    const card = printRef.value
    if (!card) return
    const rest = (1 - progress) * 100
    card.style.visibility = progress > 0.005 ? '' : 'hidden'
    card.style.transform = rest ? `translateY(${rest}%)` : ''
    card.style.clipPath = rest ? `inset(-10% -10% ${rest}% -10%)` : ''
}

const unprint = () => {
    printTl?.kill()
    showPrinted(0)
}

const shake = (amount: number) => ({ x: () => gsap.utils.random(-amount, amount), y: () => gsap.utils.random(-amount, amount) })

/** Pushes the black card out of the slot in short jerks that slip back a little. */
const print = async (delay = 0) => {
    unprint()
    await sceneLoaded
    if (isUnmounted) return
    printTl?.kill()
    if (prefersReducedMotion()) return showPrinted(1)
    const card = { progress: 0 }
    const tl = gsap.timeline({ delay, onUpdate: () => showPrinted(card.progress), onComplete: () => showPrinted(1) })
    printTl = tl
    for (let step = 1; step <= PRINT_STEPS; step += 1) {
        const target = step / PRINT_STEPS
        const isLast = step === PRINT_STEPS
        const pause = gsap.utils.random(0.05, 0.16)
        tl.to(card, { progress: target, duration: isLast ? 0.16 : gsap.utils.random(0.12, 0.24), ease: isLast ? 'power3.in' : 'power1.in' })
            .to(rootRef.value, { ...shake(1.6), duration: 0.05, repeat: 2, repeatRefresh: true, ease: 'none' }, '<')
        if (isLast) tl.call(() => { audio.playPop() })
        else tl.to(card, { progress: target - 0.018, duration: 0.07, ease: 'power1.out' }).to(card, { duration: pause })
    }
    tl.to(rootRef.value, { x: 0, y: 0, duration: 0.05 })
}

let turnTl: gsap.core.Timeline | null = null

const play = (tl: gsap.core.Timeline) => new Promise<void>((resolve) => {
    turnTl = tl
    tl.eventCallback('onComplete', resolve)
})

/** Turns the own cards onto their back; halfway, when they stand on their edge, the 3D cards take over. */
const turnOver = async (slots: HTMLElement[], removeCards: () => void) => {
    if (state.value === 'flat' || prefersReducedMotion()) return removeCards()
    isTurning.value = true
    await sceneLoaded
    const id = lobby.currentPlayerId
    const lift = (seats.value.find((seat) => seat.isOwn)?.cardWidth ?? 0) / 2 + 12
    if (scene.value) {
        await play(gsap.timeline()
            .to(slots, { z: lift * props.unit, duration: 0.35, ease: 'power2.out' }, 0)
            .to(slots, { rotateY: 90, duration: 0.4, ease: 'power1.in' }, 0.15))
    }
    removeCards()
    gsap.set(slots, { clearProps: 'transform' })
    isTurning.value = false
    await nextTick()
    if (scene.value && id) await play(scene.value.layFaceDown(id, lift))
}

let grindTl: gsap.core.Timeline | null = null

const grind = async () => {
    grindTl?.kill()
    isGround.value = false
    await Promise.all([nextTick(), sceneLoaded])
    if (scene.value && !prefersReducedMotion()) {
        const { grind: turn } = scene.value
        await new Promise<void>((resolve) => {
            grindTl = gsap.timeline({ onComplete: resolve })
                .add(turn(GRIND_SECONDS), 0)
                .to(rootRef.value, { ...shake(1.6), duration: 0.07, repeat: Math.floor((GRIND_SECONDS - 1.6) / 0.07), repeatRefresh: true, ease: 'none' }, 0.8)
                .set(rootRef.value, { x: 0, y: 0 })
        })
    }
    isGround.value = true
}

const reset = () => {
    turnTl?.kill()
    isTurning.value = false
    gsap.set(rootRef.value?.querySelectorAll('.play-slot') ?? [], { clearProps: 'transform' })
    grindTl?.kill()
    isGround.value = false
    scene.value?.reset()
    gsap.set(rootRef.value, { x: 0, y: 0 })
}

const slotPosition = () => {
    const rect = printRef.value?.parentElement?.getBoundingClientRect()
    return rect ? { x: rect.left + rect.width / 2, y: rect.bottom } : null
}

onBeforeUnmount(() => {
    isUnmounted = true
    turnTl?.kill()
    grindTl?.kill()
    printTl?.kill()
    killTweensWithin(rootRef.value)
    scene.value?.dispose()
})

defineExpose({ turnOver, grind, reset, print, unprint, slotPosition, rootEl: rootRef, loaded: sceneLoaded, skipGrind: () => { isGround.value = true } })

const spaceStyle = {
    '--perspective': PERSPECTIVE,
    '--tilt': `${STONE_TILT}deg`,
    '--recess-depth': RECESS_DEPTH,
    '--hub-height': HUB_HEIGHT,
    '--slot-height': SLOT_HEIGHT,
    '--slot-y': SLOT_Y,
    '--slot-gap': SLOT_GAP,
    '--card-ratio': CARD_RATIO,
}
</script>

<template>
    <div ref="rootRef" class="mill" :class="[`mill--${state}`, { 'mill--dimmed': dimmed }]" :style="spaceStyle">
        <canvas ref="canvasRef" class="mill__canvas" aria-hidden="true"></canvas>
        <div class="mill__veil"></div>
        <div class="stone">
            <div class="stone__plane">
                <div v-show="showsOwnSlot" class="stone__seat stone__seat--own" :style="ownSeatStyle">
                    <slot name="own" />
                </div>

                <div v-for="seat in otherSeats" :key="seat.id" class="stone__seat" :style="seat.style">
                    <div class="stone__recesses">
                        <div v-for="i in answers" :key="i" class="stone__recess">
                            <span v-if="i === 1" class="stone__name">{{ seat.name }}</span>
                        </div>
                    </div>
                    <div v-if="playedCards.has(seat.id)" class="card-set" :data-set-player-id="seat.id" @pointerdown="onCardPointerDown($event, seat.id)">
                        <div v-for="i in playedCards.get(seat.id)" :key="i" class="stone__card" aria-hidden="true"></div>
                    </div>
                </div>

                <div class="stone__stand">
                    <div ref="printRef">
                        <slot />
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>
