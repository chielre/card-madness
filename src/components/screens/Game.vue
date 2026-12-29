<script setup lang="ts">
import { computed, ref, watch, nextTick, onBeforeUnmount } from 'vue'
import gsap from 'gsap'
import { useLobbyStore } from '@/store/LobbyStore'
import { devFlag } from '@/utils/env'

import LobbyScreen from '@/components/screens/game/Lobby.vue'
import IntroScreen from '@/components/screens/game/Intro.vue'
import BoardScreen from '@/components/screens/game/Board.vue'
import ResultsScreen from '@/components/screens/game/Results.vue'
import FinalResultsScreen from '@/components/screens/game/FinalResults.vue'
import DebugControls from '@/components/game/DebugControls.vue'

const lobby = useLobbyStore()

const showLobbyScreen = computed(() => ['lobby', 'starting'].includes(lobby.phase) || (lobby.phase === 'intro' && !shouldSkipIntro.value))
const showIntroScreen = computed(() => lobby.phase === 'intro' && !shouldSkipIntro.value)
const showBoardScreen = computed(() => ['intro', 'board', 'czar', 'czar-result'].includes(lobby.phase))
const showCzarResultsScreen = computed(() => ['board', 'czar', 'czar-result'].includes(lobby.phase))
const showResultsScreen = computed(() => lobby.phase === 'results')

const LobbyScreenRef = ref<InstanceType<typeof LobbyScreen> | null>(null)
const IntroScreenRef = ref<InstanceType<typeof IntroScreen> | null>(null)
const BoardScreenRef = ref<InstanceType<typeof BoardScreen> | null>(null)
const ResultsScreenRef = ref<InstanceType<typeof ResultsScreen> | null>(null)


let introAnimationTl: gsap.core.Timeline | null = null

const shouldSkipIntro = computed(() => devFlag('DEV_SKIP_INTRO'))




const introPhaseAnimation = async () => {
    await nextTick()


    introAnimationTl?.kill()
    introAnimationTl = gsap.timeline()
        .call(() => {
            LobbyScreenRef.value?.closeReadyModal()
        })
        .to(LobbyScreenRef.value?.$el, { y: -120, autoAlpha: 0, display: "none", duration: 2, ease: 'power2.out' }, 0)
        .call(() => { IntroScreenRef.value?.runIntroAnimation() }, [], 0)
        .fromTo(
            BoardScreenRef.value?.$el,
            { autoAlpha: 0 },
            { autoAlpha: 1, duration: 0.8, ease: 'power2.out' },
            18)



}

watch(
    () => lobby.phase,
    (phase) => {
        if (phase === 'starting') {
            LobbyScreenRef.value?.openReadyModal();
        } else if (phase === 'intro') {
            if (shouldSkipIntro.value) return
            introPhaseAnimation()
        }

    }
)

watch(
    () => lobby.phase,
    (phase, prev) => {
        if (phase === prev) return

        if (phase === 'czar-result') {
            nextTick(() => {
                ResultsScreenRef.value?.startCzarResultAnimation()
            })
            return
        }

        if (prev === 'czar-result' && phase === 'board') {
            nextTick(() => {
                ResultsScreenRef.value?.startCzarResultOutroAnimation()
            })
            return
        }

        if (prev === 'czar-result') {
            ResultsScreenRef.value?.resetCzarResultAnimation()
        }
    },
    { flush: 'post' }
)

onBeforeUnmount(() => {
    introAnimationTl?.kill()
    introAnimationTl = null
})
</script>

<template>
    <div>
        <LobbyScreen v-show="showLobbyScreen" ref="LobbyScreenRef" />
        <IntroScreen v-show="showIntroScreen" ref="IntroScreenRef" />
        <BoardScreen v-show="showBoardScreen" ref="BoardScreenRef" />
        <ResultsScreen v-show="showCzarResultsScreen" ref="ResultsScreenRef" />
        <FinalResultsScreen v-show="showResultsScreen" />
        <DebugControls />
    </div>

</template>
