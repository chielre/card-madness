<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import gsap from 'gsap'
import { useLobbyStore, type SelectedCardEntry } from '@/store/LobbyStore'
import { killTweensWithin, motion, prefersReducedMotion } from '@/utils/gsap'
import { layoutSeats, type Seat } from '@/utils/stoneLayout'

const props = defineProps<{ isCardLocked: (playerId: string) => boolean }>()

const GRIND_SECONDS = 5
const SLIDE_AT = 0.9
const DROP_HEIGHT = 420

const lobby = useLobbyStore()
const rootRef = ref<HTMLElement | null>(null)
const rotorRef = ref<HTMLElement | null>(null)
const hubRef = ref<HTMLElement | null>(null)
const isGround = ref(false)

const answers = computed(() => lobby.blackCardAnswerCount)
const isOwnTurn = computed(() => lobby.canPlayCard)
const entries = computed(() => new Map((lobby.currentRound?.playerSelectedCards ?? []).map((entry) => [entry.playerId, entry])))
const showsCards = computed(() => lobby.phase === 'board' || (lobby.phase === 'czar' && !isGround.value))

const seatedPlayers = computed(() => {
    const { players, currentRoundNumber } = lobby
    const own = players.findIndex(({ id }) => id === lobby.currentPlayerId)
    return [...players.slice(Math.max(0, own)), ...players.slice(0, Math.max(0, own))].filter((player) =>
        !lobby.isPlayerCzar(player.id)
        && (entries.value.has(player.id) || (Number(player.eligibleFromRound) || 1) <= Math.max(1, currentRoundNumber)))
})

const seatStyle = ({ angle, distance, cardWidth }: Seat) => ({
    '--seat-angle': `${angle}deg`,
    '--seat-distance': distance,
    '--seat-card': cardWidth,
})

const seats = computed(() => {
    const layout = layoutSeats(seatedPlayers.value.length, answers.value)
    return seatedPlayers.value.map(({ id, name }, i) => ({
        id, name, isOwn: id === lobby.currentPlayerId, style: seatStyle(layout[i]), entry: entries.value.get(id) ?? null,
    }))
})
const otherSeats = computed(() => seats.value.filter((seat) => !(seat.isOwn && isOwnTurn.value)))
const ownSeatStyle = computed(() => seats.value.find((seat) => seat.isOwn)?.style ?? seatStyle(layoutSeats(1, answers.value)[0]))

const cardCount = (entry: SelectedCardEntry) => entry.cards?.length || entry.cardCount || answers.value

const onCardPointerDown = (event: PointerEvent, playerId: string) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    if (event.pointerType !== 'mouse') event.preventDefault()
    if (!props.isCardLocked(playerId)) lobby.requestLockBoost(playerId)
}

const unit = () => (rotorRef.value?.offsetWidth ?? 0) / 780

const dropCard = (el: Element, done: () => void) => {
    if (prefersReducedMotion()) return void gsap.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, ...motion.reducedFade, onComplete: done })
    gsap.fromTo(el,
        { z: DROP_HEIGHT * unit(), rotation: () => gsap.utils.random(-35, 35), autoAlpha: 0 },
        { z: 0, rotation: () => gsap.utils.random(-2.5, 2.5), autoAlpha: 1, duration: 0.65, ease: 'bounce.out', onComplete: done })
}

const liftCard = (el: Element, done: () => void) => {
    if (lobby.phase !== 'board' || prefersReducedMotion()) return done()
    gsap.killTweensOf(el)
    gsap.to(el, { z: DROP_HEIGHT * unit(), rotation: () => gsap.utils.random(-25, 25), autoAlpha: 0, duration: 0.35, ease: 'power2.in', onComplete: done })
}

let grindTl: gsap.core.Timeline | null = null

const slideCardsIn = () => {
    const sets = Array.from(rootRef.value?.querySelectorAll<HTMLElement>('.card-set') ?? [])
    sets.forEach((set) => {
        const distance = Number(getComputedStyle(set).getPropertyValue('--seat-distance')) * unit()
        gsap.killTweensOf(set)
        gsap.timeline()
            .to(set, { z: 0, autoAlpha: 1, duration: 0.1 })
            .to(set, { y: -distance, rotation: gsap.utils.random(-30, 30), scale: 0.7, duration: GRIND_SECONDS - SLIDE_AT - 0.9, ease: 'power1.inOut' }, gsap.utils.random(0, 0.6))
    })
}

const grind = async () => {
    grindTl?.kill()
    isGround.value = false
    await nextTick()
    const rotor = rotorRef.value
    if (!rotor || prefersReducedMotion()) {
        isGround.value = true
        return
    }
    await new Promise<void>((resolve) => {
        grindTl = gsap.timeline({ onComplete: resolve })
            .fromTo(rotor, { rotation: 0 }, { rotation: 360, duration: GRIND_SECONDS, ease: 'power1.inOut' }, 0)
            .fromTo(hubRef.value, { rotation: 0 }, { rotation: -360, duration: GRIND_SECONDS, ease: 'power1.inOut' }, 0)
            .to(rootRef.value, { x: () => gsap.utils.random(-2, 2), y: () => gsap.utils.random(-2, 2), duration: 0.07, repeat: Math.floor((GRIND_SECONDS - 1.6) / 0.07), repeatRefresh: true, ease: 'none' }, 0.8)
            .call(slideCardsIn, [], SLIDE_AT)
            .set(rootRef.value, { x: 0, y: 0 })
    })
    isGround.value = true
}

const reset = () => {
    grindTl?.kill()
    isGround.value = false
    gsap.set([rotorRef.value, hubRef.value], { rotation: 0 })
    gsap.set(rootRef.value, { x: 0, y: 0 })
}

const hubCenter = () => {
    const rect = hubRef.value?.getBoundingClientRect()
    return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null
}

onBeforeUnmount(() => {
    grindTl?.kill()
    killTweensWithin(rootRef.value)
})

defineExpose({ grind, reset, hubCenter, rootEl: rootRef, skipGrind: () => { isGround.value = true } })
</script>

<template>
    <div ref="rootRef" class="stone">
        <div class="stone__plane">
            <div v-for="layer in 11" :key="layer" class="stone__layer" :style="{ '--layer': layer }"></div>

            <div ref="rotorRef" class="stone__rotor">
                <div class="stone__top"></div>

                <div v-show="isOwnTurn" class="stone__seat stone__seat--own" :style="ownSeatStyle">
                    <slot name="own" />
                </div>

                <div v-for="seat in otherSeats" :key="seat.id" class="stone__seat" :style="seat.style">
                    <div class="stone__recesses">
                        <div v-for="i in answers" :key="i" class="stone__recess">
                            <span v-if="i === 1" class="stone__name">{{ seat.name }}</span>
                        </div>
                    </div>
                    <Transition :css="false" @enter="dropCard" @leave="liftCard">
                        <div v-if="seat.entry && showsCards" class="card-set" :data-set-player-id="seat.id" @pointerdown="onCardPointerDown($event, seat.id)">
                            <div v-for="i in cardCount(seat.entry)" :key="i" class="madness-card card-white card-back stone__card" aria-hidden="true"></div>
                        </div>
                    </Transition>
                </div>
            </div>

            <div v-for="layer in 7" :key="layer" class="stone__hub-layer" :style="{ '--layer': layer }"></div>
            <div ref="hubRef" class="stone__hub"></div>
            <div class="stone__stand">
                <slot />
                <div class="stone__foot"></div>
            </div>
        </div>
    </div>
</template>
