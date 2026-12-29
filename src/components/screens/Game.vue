<script setup lang="ts">
import { computed, ref, watch, nextTick, onBeforeUnmount } from 'vue'
import gsap from 'gsap'
import { useLobbyStore } from '@/store/LobbyStore'
import { flyUpLeave } from '@/utils/transitionHooks'

import LobbyScreen from '@/components/screens/game/Lobby.vue'
import IntroScreen from '@/components/screens/game/Intro.vue'
import CzarSelectionScreen from '@/components/screens/game/CzarSelection.vue'
import BoardScreen from '@/components/screens/game/Board.vue'
import ResultsScreen from '@/components/screens/game/Results.vue'
import FinalResultsScreen from '@/components/screens/game/FinalResults.vue'
import DebugControls from '@/components/game/DebugControls.vue'

const lobby = useLobbyStore()

const showLobbyScreen = computed(() => ['lobby', 'starting', 'intro'].includes(lobby.phase))
const showIntroScreen = computed(() => lobby.phase === 'intro')
const showBoardScreen = computed(() => ['intro', 'board', 'czar', 'czar-result'].includes(lobby.phase))
const showCzarResultsScreen = computed(() => ['board', 'czar', 'czar-result'].includes(lobby.phase))
const showResultsScreen = computed(() => lobby.phase === 'results')

const LobbyScreenRef = ref<InstanceType<typeof LobbyScreen> | null>(null)
const IntroScreenRef = ref<InstanceType<typeof IntroScreen> | null>(null)
const BoardScreenRef = ref<InstanceType<typeof BoardScreen> | null>(null)
const ResultsScreenRef = ref<InstanceType<typeof ResultsScreen> | null>(null)


// The last pack of Intro.vue leaves the screen around this time.
const INTRO_BOARD_AT = 19

let introAnimationTl: gsap.core.Timeline | null = null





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
            INTRO_BOARD_AT)
        .call(() => { BoardScreenRef.value?.playEntrance() }, [], INTRO_BOARD_AT)



}

watch(
    () => lobby.phase,
    (phase) => {
        if (phase === 'lobby') {
            introAnimationTl?.kill()
            introAnimationTl = null
            gsap.set(LobbyScreenRef.value?.$el ?? [], { clearProps: 'all' })
            gsap.set(BoardScreenRef.value?.$el ?? [], { clearProps: 'opacity,visibility' })
        } else if (phase === 'starting') {
            LobbyScreenRef.value?.openReadyModal();
        } else if (phase === 'intro') {
            introPhaseAnimation()
        }

    }
)

watch(
    () => lobby.phase,
    (phase, prev) => {
        if (phase === prev) return

        if (prev === 'czar-selection' && phase === 'board') {
            introAnimationTl?.progress(1, true)
            BoardScreenRef.value?.playEntrance()
            return
        }

        if (prev === 'intro' && phase === 'board' && (introAnimationTl?.time() ?? INTRO_BOARD_AT) < INTRO_BOARD_AT) {
            introAnimationTl?.progress(1)
        }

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
        <Transition :css="false" @leave="flyUpLeave">
            <CzarSelectionScreen v-if="lobby.phase === 'czar-selection'" />
        </Transition>
        <BoardScreen v-show="showBoardScreen" ref="BoardScreenRef" />
        <ResultsScreen v-show="showCzarResultsScreen" ref="ResultsScreenRef" />
        <FinalResultsScreen v-show="showResultsScreen" />
        <DebugControls />
    </div>

</template>
