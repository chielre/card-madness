<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import gsap from 'gsap'
import Check from 'vue-material-design-icons/Check.vue'
import Crown from 'vue-material-design-icons/Crown.vue'

import GameHeaderActions from '@/components/game/GameHeaderActions.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import Badge from '@/components/ui/Badge.vue'
import { useAudioStore } from '@/store/AudioStore'
import { useLobbyStore } from '@/store/LobbyStore'
import { getCzarQuestionTexts, resolveCzarQuestion, shuffled } from '@/utils/cards'
import { killTweensWithin, motion, prefersReducedMotion } from '@/utils/gsap'
import { serverNow } from '@/utils/serverClock'

const lobby = useLobbyStore()
const audio = useAudioStore()
const { t } = useI18n()

const REEL_LENGTH = 30
const REEL_TARGET = REEL_LENGTH - 3
const MIN_REEL_SECONDS = 1.5
const MIN_INTRO_SECONDS = 1.8
const TICK_INTERVAL_MS = 60
const WINNER_ROTATION = 7

const rootRef = ref<HTMLElement | null>(null)
const questionRef = ref<HTMLElement | null>(null)
const timerFillRef = ref<HTMLElement | null>(null)
const reelRef = ref<HTMLElement | null>(null)
const winnerCardRef = ref<HTMLElement | null>(null)
const shockwaveRef = ref<HTMLElement | null>(null)
const introRef = ref<HTMLElement | null>(null)
const isIntro = ref(false)
const reelQuestions = ref<string[]>([])
const isDrawing = computed(() => reelQuestions.value.length > 0)

const selection = computed(() => lobby.czarSelection)
const isVoting = computed(() => selection.value?.status === 'voting')
const canVote = computed(() => isVoting.value && !isIntro.value && !isDrawing.value && !selection.value?.myVote)
const question = computed(() => (selection.value && resolveCzarQuestion(selection.value.question)) ?? t('czar_selection_title'))
const winnerId = computed(() => (selection.value?.status === 'decided' ? selection.value.ranking[0]?.playerId ?? null : null))
const winnerName = computed(() => lobby.getPlayer(winnerId.value ?? '')?.name ?? '')
const isWinnerRevealed = ref(!!winnerId.value)
const revealedWinnerId = computed(() => (isWinnerRevealed.value ? winnerId.value : null))
const showsOrder = computed(() => !!revealedWinnerId.value && lobby.settings.czarSelectionMode !== 'always')

const tiles = computed(() => {
    const { votedIds = [], votes = {}, ranking = [] } = selection.value ?? {}
    return lobby.players.map((player) => ({
        id: player.id,
        name: player.name,
        isMe: player.id === lobby.currentPlayerId,
        hasVoted: votedIds.includes(player.id),
        voters: Object.keys(votes).filter((id) => votes[id] === player.id).map((id) => lobby.getPlayer(id)?.name).filter(Boolean),
        place: ranking.findIndex((entry) => entry.playerId === player.id) + 1,
    }))
})

const statusText = computed(() => {
    const current = selection.value
    if (!current) return ''
    if (isDrawing.value) return t('czar_selection_drawing')
    if (current.status === 'tie') return t('czar_selection_tie')
    if (current.status === 'decided') {
        return isWinnerRevealed.value ? t('czar_selection_winner', { name: winnerName.value }) : t('czar_selection_counting')
    }
    if (!current.myVote) return t('czar_selection_choose')
    return t('czar_selection_waiting', { voted: current.votedIds.length, total: lobby.players.length })
})

const enter = (targets: gsap.TweenTarget, stagger = 0) => {
    if (prefersReducedMotion()) return gsap.fromTo(targets, { autoAlpha: 0 }, { autoAlpha: 1, ...motion.reducedFade })
    return gsap.fromTo(targets, { autoAlpha: 0, y: motion.offset }, { autoAlpha: 1, y: 0, ...motion.enter, stagger, clearProps: 'opacity,visibility,transform' })
}

let introTl: gsap.core.Timeline | null = null
let drawTl: gsap.core.Timeline | null = null
let winnerTl: gsap.core.Timeline | null = null

const tileEls = () => rootRef.value?.querySelectorAll('[data-vote-player]') ?? []

const buildReel = (texts: string[]) => {
    const others = shuffled(texts.filter((text) => text !== question.value))
    return Array.from({ length: REEL_LENGTH }, (_, i) => (i === REEL_TARGET ? question.value : others[i % others.length]))
}

const openVote = () => {
    reelQuestions.value = []
    enter(tileEls(), motion.stagger)
    void nextTick(runTimer)
}

const playIntro = (root: HTMLElement, seconds: number) => {
    const names = gsap.utils.shuffle(Array.from(root.querySelectorAll<HTMLElement>('[data-intro-name]')))
    const crown = root.querySelector('[data-intro-crown]')
    const leave = 0.35
    const searchAt = 1.15
    const search = { step: 0 }
    const steps = 12
    let current = -1

    const highlight = () => {
        const step = Math.min(steps - 1, Math.floor(search.step))
        if (step === current) return
        current = step
        names.forEach((el, i) => el.classList.toggle('bg-yellow-300', i === step % names.length))
        void audio.playPop()
    }

    introTl = gsap.timeline({
        onComplete: () => {
            isIntro.value = false
            void nextTick(() => {
                enter(rootRef.value?.querySelectorAll('[data-intro-hidden]') ?? [])
                void showQuestion(false)
            })
        },
    })
        .from(crown, { y: -window.innerHeight * 0.7, rotate: -50, duration: 0.7, ease: 'bounce.out' }, 0)
        .call(() => void audio.playReadySwoosh(), [], 0.05)
        .from(root.querySelector('[data-intro-title]'), { scale: 0, autoAlpha: 0, duration: 0.55, ease: 'back.out(2)' }, 0.3)
        .from(root.querySelector('[data-intro-text]'), { autoAlpha: 0, y: motion.offset, ...motion.enter }, 0.6)
        .from(names, { autoAlpha: 0, scale: 0.7, ...motion.pop, stagger: Math.min(motion.stagger, 0.4 / names.length) }, 0.75)
        .to(search, { step: steps, duration: seconds - leave - searchAt, ease: 'none', onUpdate: highlight }, searchAt)
        .to(crown, { rotate: 12, duration: 0.22, ease: 'power1.inOut', repeat: Math.max(1, Math.floor((seconds - leave - searchAt) / 0.22) - 1), yoyo: true }, searchAt)
        .to(root, { autoAlpha: 0, scale: 1.12, duration: leave, ease: 'power2.in' }, seconds - leave)
}

const showQuestion = async (withIntro = true) => {
    introTl?.kill()
    drawTl?.kill()
    winnerTl?.kill()
    isIntro.value = false
    const current = selection.value
    if (!current) return

    const introSeconds = ((current.lotteryStartsAt ?? 0) - serverNow()) / 1000
    if (withIntro && current.status === 'voting' && introSeconds >= MIN_INTRO_SECONDS && !prefersReducedMotion()) {
        isIntro.value = true
        await nextTick()
        if (introRef.value) return playIntro(introRef.value, introSeconds)
        isIntro.value = false
    }

    const seconds = ((current.votingOpensAt ?? 0) - serverNow()) / 1000
    const reel = buildReel(getCzarQuestionTexts(lobby.selectedPacks))
    if (current.status !== 'voting' || prefersReducedMotion() || seconds < MIN_REEL_SECONDS || !reel[0]) {
        if (questionRef.value) enter(questionRef.value)
        return openVote()
    }

    gsap.killTweensOf(tileEls())
    gsap.set(tileEls(), { autoAlpha: 0 })
    reelQuestions.value = reel
    await nextTick()
    if (reelRef.value) spinReel(reelRef.value, seconds)
}

const spinReel = (reel: HTMLElement, seconds: number) => {
    const cards = Array.from(reel.children) as HTMLElement[]
    const centers = cards.map((card) => card.offsetLeft + card.offsetWidth / 2)
    const step = centers[1] - centers[0]
    const target = cards[REEL_TARGET]
    const position = { x: -centers[1] }
    let passed = 1
    let lastTickAt = 0

    const place = () => {
        gsap.set(reel, { x: position.x })
        cards.forEach((card, i) => {
            const distance = Math.min(3, Math.abs(centers[i] + position.x) / step)
            gsap.set(card, { scale: 1 - 0.16 * Math.min(1, distance), opacity: 1 - 0.28 * distance })
        })
        const nearest = Math.round((-position.x - centers[0]) / step)
        if (nearest === passed || performance.now() - lastTickAt < TICK_INTERVAL_MS) return
        passed = nearest
        lastTickAt = performance.now()
        void audio.playPop()
    }

    place()
    const settle = 0.4
    const reveal = 0.7
    drawTl = gsap.timeline({ onComplete: openVote })
        .from(reel, { autoAlpha: 0, duration: 0.25 }, 0)
        .to(position, { x: -centers[REEL_TARGET] - step * 0.36, duration: seconds - settle - reveal, ease: 'power3.out', onUpdate: place }, 0)
        .to(position, { x: -centers[REEL_TARGET], duration: settle, ease: 'back.out(2)', onUpdate: place })
        .to(cards.filter((card) => card !== target), { y: 140, autoAlpha: 0, rotate: () => gsap.utils.random(-14, 14), duration: 0.35, ease: 'power2.in' })
        .fromTo(target, { scale: 1 }, { scale: 1.12, duration: 0.18, ease: 'power2.out' }, '<')
        .to(target, { scale: 1, duration: reveal - 0.18, ease: 'elastic.out(1, 0.5)' })
}

const revealWinner = async () => {
    introTl?.kill()
    isIntro.value = false
    drawTl?.kill()
    if (isDrawing.value) openVote()
    await nextTick()
    const card = winnerCardRef.value
    if (!card) return
    gsap.set(card, { rotate: WINNER_ROTATION })
    if (isWinnerRevealed.value) return
    if (prefersReducedMotion()) {
        isWinnerRevealed.value = true
        enter(card)
        return
    }

    gsap.killTweensOf(questionRef.value)
    gsap.set(card, { autoAlpha: 0 })
    winnerTl = gsap.timeline({ delay: 1.2 })
        .call(() => void audio.playReadySwoosh())
        .fromTo(card,
            { scale: 3.4, y: -320, rotate: -32 },
            { scale: 1, y: 0, rotate: WINNER_ROTATION, duration: 0.42, ease: 'power4.in' }, 0)
        .to(card, { autoAlpha: 1, duration: 0.12, ease: 'none' }, 0)
        .addLabel('impact')
        .call(() => {
            isWinnerRevealed.value = true
            void audio.playPop()
        }, [], 'impact')
        .fromTo(card, { scaleX: 1.12, scaleY: 0.86 }, { scaleX: 1, scaleY: 1, duration: 0.6, ease: 'elastic.out(1, 0.45)', immediateRender: false }, 'impact')
        .fromTo(questionRef.value, { scale: 0.88, y: 18, rotate: 0 }, { scale: 1, y: 0, rotate: -4, duration: 0.7, ease: 'elastic.out(1, 0.45)', immediateRender: false }, 'impact')
        .fromTo(shockwaveRef.value, { scale: 0.4, opacity: 0.9 }, { scale: 2.6, opacity: 0, duration: 0.55, ease: 'power2.out', immediateRender: false }, 'impact')
        .to(rootRef.value?.querySelectorAll('[data-shake]') ?? [], { keyframes: { x: [0, -14, 11, -8, 5, 0], y: [0, 10, -6, 4, -2, 0] }, duration: 0.4, ease: 'none' }, 'impact')
}

const runTimer = () => {
    const el = timerFillRef.value
    if (!el) return
    gsap.killTweensOf(el)
    if (!isVoting.value || isDrawing.value || lobby.phaseTimerPhase !== 'czar-selection' || !lobby.phaseTimerDurationMs) return
    const now = serverNow()
    const remainingMs = Math.max(0, lobby.phaseTimerExpiresAt - now)
    const voteTimeMs = lobby.phaseTimerExpiresAt - (selection.value?.votingOpensAt ?? lobby.phaseTimerExpiresAt - lobby.phaseTimerDurationMs)
    gsap.fromTo(el, { width: `${Math.min(1, remainingMs / voteTimeMs) * 100}%` }, { width: '0%', duration: remainingMs / 1000, ease: 'none' })
}

watch(() => [lobby.phaseTimerExpiresAt, selection.value?.status], () => nextTick(runTimer))
watch(() => selection.value && `${selection.value.question.pack}:${selection.value.question.question_id}:${selection.value.attempt}`, () => {
    isWinnerRevealed.value = false
    void nextTick(() => showQuestion())
})
watch(winnerId, (id) => { if (id) void revealWinner() })

onMounted(() => {
    void showQuestion()
    if (winnerId.value) void revealWinner()
    runTimer()
})
onBeforeUnmount(() => {
    introTl?.kill()
    drawTl?.kill()
    winnerTl?.kill()
    killTweensWithin(rootRef.value)
})
</script>

<template>
    <div ref="rootRef" class="flex flex-col items-center gap-6">
        <div class="absolute top-0 left-1/2 -translate-x-1/2 w-screen px-8 flex justify-between z-30" data-fly-hide>
            <div class="p-4 flex-1 flex items-center">
                <AppLogo :width="150" />
            </div>
            <GameHeaderActions />
        </div>

        <div v-if="isIntro" ref="introRef" class="fixed inset-0 z-20 flex flex-col items-center justify-center gap-5 px-6 text-center pointer-events-none" data-czar-intro>
            <Crown :size="150" class="text-yellow-400 drop-shadow-[0_8px_0_#000]" data-intro-crown />
            <h1 class="text-display" data-intro-title>{{ $t('czar_selection_title') }}</h1>
            <p class="text-heading text-white text-outline-black" data-intro-text>{{ $t('czar_selection_intro') }}</p>
            <div class="mt-4 flex max-w-4xl flex-wrap justify-center gap-3">
                <span v-for="tile in tiles" :key="tile.id" class="rounded-xl border-4 border-b-8 border-black bg-white px-4 py-2 text-lg font-black text-black" data-intro-name>{{ tile.name }}</span>
            </div>
        </div>

        <div class="text-center" :class="{ invisible: isIntro }" data-fly data-shake data-intro-hidden>
            <h1 class="text-title text-white text-outline-black">{{ $t('czar_selection_title') }}</h1>
            <Badge v-if="selection && selection.attempt > 1" class="mt-2" color="yellow" size="md">{{ $t('czar_selection_attempt', { n: selection.attempt, max: selection.maxAttempts }) }}</Badge>
        </div>

        <div class="relative" :class="{ invisible: isIntro }">
            <div data-fly data-shake>
                <div ref="questionRef" class="madness-card card-black" :class="{ invisible: isDrawing }" data-czar-question>{{ question }}</div>
            </div>
            <div v-if="isDrawing" class="absolute inset-y-0 left-1/2 w-screen -translate-x-1/2 overflow-x-clip" aria-hidden="true">
                <div ref="reelRef" class="absolute left-1/2 top-0 flex gap-4">
                    <div v-for="(text, index) in reelQuestions" :key="index" class="madness-card card-black shrink-0">{{ text }}</div>
                </div>
                <div class="czar-reel-pointer"></div>
            </div>
            <template v-if="winnerId">
                <div ref="shockwaveRef" class="absolute left-1/2 top-1/2 size-72 -translate-x-1/2 -translate-y-1/2 rounded-full border-8 border-white opacity-0 pointer-events-none"></div>
                <div class="absolute left-7 top-14" data-fly>
                    <div ref="winnerCardRef" class="madness-card card-white shadow-[0_18px_30px_rgba(0,0,0,0.45)]" data-czar-winner>
                        <div class="flex h-full flex-col items-center justify-center gap-2 text-center">
                            <Crown :size="56" class="text-yellow-500" />
                            <span class="max-w-full text-heading [overflow-wrap:anywhere]">{{ winnerName }}</span>
                        </div>
                    </div>
                </div>
            </template>
        </div>

        <div class="czar-rating-bar w-96" :class="{ invisible: !isVoting || isDrawing || isIntro }">
            <div ref="timerFillRef" class="czar-rating-bar__fill"></div>
        </div>

        <p class="text-heading text-white text-outline-black text-center" :class="{ invisible: isIntro }" role="status" data-fly data-shake data-intro-hidden>{{ statusText }}</p>

        <div class="flex min-h-36 flex-wrap justify-center items-start gap-4 max-w-6xl" :class="{ invisible: isIntro }" data-shake>
            <div v-for="tile in tiles" :key="tile.id" class="flex flex-col items-center gap-2" data-fly :data-vote-player="tile.id">
                <button
                    type="button"
                    class="relative flex items-center gap-2 border-4 border-b-8 border-black rounded-xl px-5 py-3 text-xl font-black text-black transition duration-150"
                    :class="[
                        tile.id === revealedWinnerId || (!revealedWinnerId && selection?.myVote === tile.id) ? 'bg-yellow-300' : 'bg-white',
                        canVote ? 'cursor-pointer hover:-translate-y-1 active:translate-y-0.5' : 'cursor-default',
                        isVoting && selection?.myVote && selection.myVote !== tile.id ? 'opacity-60' : '',
                    ]"
                    :disabled="!canVote"
                    :aria-pressed="selection?.myVote === tile.id"
                    @click="lobby.voteForCzar(tile.id)"
                >
                    <Crown v-if="tile.id === revealedWinnerId" :size="24" />
                    <span v-else-if="showsOrder" class="text-gray-500">{{ tile.place }}.</span>
                    {{ tile.name }}
                    <span v-if="tile.isMe" class="text-sm text-gray-600">({{ $t('czar_selection_you') }})</span>
                    <span v-if="isVoting && tile.hasVoted" class="absolute -top-3 -right-3 rounded-full border-3 border-black bg-green-300 p-0.5">
                        <Check :size="16" />
                    </span>
                </button>
                <template v-if="!isVoting && tile.voters.length">
                    <Badge color="purple" size="md">{{ $t('czar_selection_votes', tile.voters.length) }}</Badge>
                    <span class="max-w-48 text-center text-sm font-bold text-white">{{ tile.voters.join(', ') }}</span>
                </template>
            </div>
        </div>
    </div>
</template>
