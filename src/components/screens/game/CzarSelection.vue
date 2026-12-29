<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import gsap from 'gsap'
import Check from 'vue-material-design-icons/Check.vue'
import Crown from 'vue-material-design-icons/Crown.vue'

import GameHeaderActions from '@/components/game/GameHeaderActions.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import Badge from '@/components/ui/Badge.vue'
import { useLobbyStore } from '@/store/LobbyStore'
import { resolveCzarQuestion } from '@/utils/cards'
import { cssAttr } from '@/utils/dom'
import { killTweensWithin, motion, prefersReducedMotion } from '@/utils/gsap'
import { serverNow } from '@/utils/serverClock'

const lobby = useLobbyStore()
const { t } = useI18n()

const rootRef = ref<HTMLElement | null>(null)
const questionRef = ref<HTMLElement | null>(null)
const timerFillRef = ref<HTMLElement | null>(null)

const selection = computed(() => lobby.czarSelection)
const isVoting = computed(() => selection.value?.status === 'voting')
const canVote = computed(() => isVoting.value && !selection.value?.myVote)
const question = computed(() => (selection.value && resolveCzarQuestion(selection.value.question)) ?? t('czar_selection_title'))
const winnerId = computed(() => (selection.value?.status === 'decided' ? selection.value.ranking[0]?.playerId ?? null : null))
const showsOrder = computed(() => selection.value?.status === 'decided' && lobby.settings.czarSelectionMode !== 'always')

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
    if (current.status === 'tie') return t('czar_selection_tie')
    if (current.status === 'decided') {
        const name = lobby.getPlayer(winnerId.value ?? '')?.name ?? ''
        return t(current.drawn ? 'czar_selection_drawn' : 'czar_selection_winner', { name })
    }
    if (!current.myVote) return t('czar_selection_choose')
    return t('czar_selection_waiting', { voted: current.votedIds.length, total: lobby.players.length })
})

const enter = (targets: gsap.TweenTarget, stagger = 0) => {
    if (prefersReducedMotion()) return gsap.fromTo(targets, { autoAlpha: 0 }, { autoAlpha: 1, ...motion.reducedFade })
    return gsap.fromTo(targets, { autoAlpha: 0, y: motion.offset }, { autoAlpha: 1, y: 0, ...motion.enter, stagger, clearProps: 'opacity,visibility,transform' })
}

const showQuestion = () => {
    const el = questionRef.value
    if (!el) return
    gsap.killTweensOf(el)
    if (prefersReducedMotion()) return enter(el)
    gsap.fromTo(el, { autoAlpha: 0, y: 160, rotate: -8 }, { autoAlpha: 1, y: 0, rotate: 0, duration: 0.7, ease: 'cardBounce', clearProps: 'opacity,visibility,transform' })
}

const popWinner = () => {
    const el = rootRef.value?.querySelector(`[data-vote-player="${cssAttr(winnerId.value ?? '')}"]`)
    if (!el || prefersReducedMotion()) return
    gsap.fromTo(el, { scale: 0.8 }, { scale: 1.12, duration: 0.8, ease: 'elastic.out(1, 0.5)' })
}

const runTimer = () => {
    const el = timerFillRef.value
    if (!el) return
    gsap.killTweensOf(el)
    const remainingMs = Math.max(0, lobby.phaseTimerExpiresAt - serverNow())
    if (!isVoting.value || lobby.phaseTimerPhase !== 'czar-selection' || !lobby.phaseTimerDurationMs) return
    gsap.fromTo(el, { width: `${Math.min(1, remainingMs / lobby.phaseTimerDurationMs) * 100}%` }, { width: '0%', duration: remainingMs / 1000, ease: 'none' })
}

watch(() => [lobby.phaseTimerExpiresAt, selection.value?.status], () => nextTick(runTimer))
watch(() => selection.value && `${selection.value.question.pack}:${selection.value.question.question_id}:${selection.value.attempt}`, () => nextTick(showQuestion))
watch(winnerId, (id) => { if (id) void nextTick(popWinner) })

onMounted(() => {
    showQuestion()
    enter(rootRef.value?.querySelectorAll('[data-vote-player]') ?? [], motion.stagger)
    runTimer()
})
onBeforeUnmount(() => killTweensWithin(rootRef.value))
</script>

<template>
    <div ref="rootRef" class="flex flex-col items-center gap-6">
        <div class="absolute top-0 left-1/2 -translate-x-1/2 w-screen px-8 flex justify-between z-30">
            <div class="p-4 flex-1 flex items-center">
                <AppLogo :width="150" />
            </div>
            <GameHeaderActions />
        </div>

        <div class="text-center">
            <h1 class="text-title text-white text-outline-black">{{ $t('czar_selection_title') }}</h1>
            <Badge v-if="selection && selection.attempt > 1" class="mt-2" color="yellow" size="md">{{ $t('czar_selection_attempt', { n: selection.attempt, max: selection.maxAttempts }) }}</Badge>
        </div>

        <div ref="questionRef" class="madness-card card-black" data-czar-question>{{ question }}</div>

        <div class="czar-rating-bar w-96" :class="{ invisible: !isVoting }">
            <div ref="timerFillRef" class="czar-rating-bar__fill"></div>
        </div>

        <p class="text-heading text-white text-outline-black text-center" role="status">{{ statusText }}</p>

        <div class="flex flex-wrap justify-center items-start gap-4 max-w-6xl">
            <div v-for="tile in tiles" :key="tile.id" class="flex flex-col items-center gap-2" :data-vote-player="tile.id">
                <button
                    type="button"
                    class="relative flex items-center gap-2 border-4 border-b-8 border-black rounded-xl px-5 py-3 text-xl font-black text-black transition duration-150"
                    :class="[
                        tile.id === winnerId || selection?.myVote === tile.id ? 'bg-yellow-300' : 'bg-white',
                        canVote ? 'cursor-pointer hover:-translate-y-1 active:translate-y-0.5' : 'cursor-default',
                        isVoting && selection?.myVote && selection.myVote !== tile.id ? 'opacity-60' : '',
                    ]"
                    :disabled="!canVote"
                    :aria-pressed="selection?.myVote === tile.id"
                    @click="lobby.voteForCzar(tile.id)"
                >
                    <Crown v-if="tile.id === winnerId" :size="24" />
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
