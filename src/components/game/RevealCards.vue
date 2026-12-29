<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import gsap from 'gsap'
import { useLobbyStore, type SelectedCardEntry } from '@/store/LobbyStore'
import { isWrittenCard, whiteCardFaceHtml } from '@/utils/cards'
import { killTweensWithin, prefersReducedMotion } from '@/utils/gsap'
import { serverNow } from '@/utils/serverClock'
import { REVEAL_CARD_GAP, layoutReveal } from '@/utils/stoneLayout'

const props = defineProps<{ width: number; height: number }>()

const DEAL_STAGGER = 0.09
const FLIP_STAGGER = 0.08

const lobby = useLobbyStore()
const rootRef = ref<HTMLElement | null>(null)
const isShown = ref(false)
const isFaceUp = ref(false)
const entries = shallowRef<SelectedCardEntry[]>([])
let dealTl: gsap.core.Timeline | null = null

const isPickOpen = ref(false)
let pickTimer: ReturnType<typeof setTimeout> | undefined
watch(() => lobby.currentRound?.czarPickOpensAt ?? 0, (opensAt) => {
    clearTimeout(pickTimer)
    const waitMs = opensAt - serverNow()
    isPickOpen.value = waitMs <= 0
    if (waitMs > 0) pickTimer = setTimeout(() => { isPickOpen.value = true }, waitMs)
}, { immediate: true })

const canPick = computed(() => lobby.phase === 'czar' && lobby.isCurrentPlayerCzar && isFaceUp.value && isPickOpen.value)
const pickedPlayerId = computed(() => lobby.currentRound?.cardSelector?.selectedCard?.playerId ?? null)
const cardsPerSet = computed(() => Math.max(1, ...entries.value.map((entry) => entry.resolved?.length ?? 0)))
const layout = computed(() => layoutReveal(entries.value.length, cardsPerSet.value, props.width, props.height))
const sets = computed(() => entries.value.map((entry) => ({
    entry,
    faces: (entry.resolved ?? []).map((card) => ({ html: whiteCardFaceHtml(card), written: isWrittenCard(card) })),
})))

watch(() => [lobby.phase, lobby.selectedEntriesForBoard] as const, ([phase, next]) => {
    if (phase === 'czar') entries.value = next.filter((entry) => entry.resolved?.length)
    else if (phase !== 'czar-result') hide()
}, { immediate: true })

const pick = (entry: SelectedCardEntry) => {
    if (canPick.value) lobby.queueCzarSelectedEntry({ playerId: entry.playerId, cards: entry.cards ?? null })
}

function hide() {
    dealTl?.kill()
    isShown.value = false
    isFaceUp.value = false
    entries.value = []
}

const turnFaceUp = () => {
    const cards = Array.from(rootRef.value?.querySelectorAll<HTMLElement>('.card-flip') ?? [])
    cards.forEach((card) => {
        gsap.set(card.querySelector('.card-flip-back'), { rotateY: 180, autoAlpha: 0 })
        gsap.set(card.querySelector('.card-flip-front'), { rotateY: 0, autoAlpha: 1 })
    })
    isFaceUp.value = true
}

const cardsKnown = () => new Promise<void>((resolve) => {
    const stop = watch(entries, (list) => {
        if (!list.length) return
        stop()
        resolve()
    })
})

/** Deals the sets out of `origin` and turns them over; without an origin they are shown at once. */
const reveal = async (origin: { x: number; y: number } | null) => {
    if (!entries.value.length) await cardsKnown()
    isShown.value = true
    await nextTick()
    const root = rootRef.value
    if (!root) return
    if (!origin || prefersReducedMotion()) return turnFaceUp()

    const setEls = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal-set]'))
    const cards = Array.from(root.querySelectorAll<HTMLElement>('.card-flip'))
    await new Promise<void>((resolve) => {
        dealTl = gsap.timeline({ onComplete: resolve })
        const tl = dealTl
        setEls.forEach((el, i) => {
            const rect = el.getBoundingClientRect()
            tl.fromTo(el,
                { x: origin.x - rect.left - rect.width / 2, y: origin.y - rect.top - rect.height / 2, scale: 0.25, rotation: gsap.utils.random(-60, 60), autoAlpha: 0 },
                { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.65, ease: 'cardBounce', clearProps: 'transform' }, i * DEAL_STAGGER)
                .to(el, { autoAlpha: 1, duration: 0.15 }, i * DEAL_STAGGER)
        })
        const flipAt = setEls.length * DEAL_STAGGER + 0.75
        cards.forEach((card, i) => {
            const back = card.querySelector('.card-flip-back')
            const front = card.querySelector('.card-flip-front')
            const at = flipAt + i * FLIP_STAGGER
            tl.to(card, { y: -18, duration: 0.2, ease: 'power2.out' }, at)
                .fromTo(back, { rotateY: 0, autoAlpha: 1 }, { rotateY: 180, autoAlpha: 0, duration: 0.45, ease: 'power2.inOut' }, at + 0.05)
                .fromTo(front, { rotateY: -180, autoAlpha: 0 }, { rotateY: 0, autoAlpha: 1, duration: 0.5, ease: 'power2.inOut' }, at + 0.1)
                .to(card, { y: 0, duration: 0.35, ease: 'power2.inOut', clearProps: 'transform' }, at + 0.25)
        })
    })
    isFaceUp.value = true
}

onBeforeUnmount(() => {
    clearTimeout(pickTimer)
    dealTl?.kill()
    killTweensWithin(rootRef.value)
})

defineExpose({ reveal, hide, rootEl: rootRef })
</script>

<template>
    <div class="reveal" :style="{ '--reveal-card': `${layout.cardWidth}px` }">
        <div v-if="isShown" ref="rootRef" class="reveal__sets" :style="{ width: `${layout.rowWidth}px`, gap: `${layout.gap}px 0` }">
            <div
                v-for="{ entry, faces } in sets"
                :key="entry.playerId"
                data-reveal-set
                class="reveal__set"
                :style="{ gap: `${REVEAL_CARD_GAP}px`, marginInline: `${layout.gap / 2}px` }"
            >
                <div
                    v-for="(face, i) in faces"
                    :key="i"
                    class="card-flip"
                    :class="{ 'card-selectable': canPick, 'card-selected': pickedPlayerId === entry.playerId }"
                    :data-selected-player-id="entry.playerId"
                    @click="pick(entry)"
                >
                    <div class="card-flip-inner">
                        <div class="madness-card card-white card-back card-flip-back" aria-hidden="true"></div>
                        <div class="madness-card card-white card-flip-front" :class="{ 'card-written': face.written }" v-html="face.html"></div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>
