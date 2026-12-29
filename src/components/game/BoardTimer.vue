<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { serverNow } from "@/utils/serverClock"
import { useSlideVisibility } from "@/composables/useSlideVisibility"

import CountdownTimer from "@/components/CountdownTimer.vue"
import RoundDial from "@/components/game/RoundDial.vue"

const props = defineProps<{
  phase: string
  roundStartedTick: number
  roundTimerExpiresAt: number
  roundTimerDurationMs: number
  phaseTimerPhase: string
  phaseTimerExpiresAt: number
  phaseTimerDurationMs: number
  roundCount?: number
  gameRound?: number
}>()

const timerRef = ref<InstanceType<typeof CountdownTimer> | null>(null)
const timerWrapRef = ref<HTMLElement | null>(null)

const timerMode = ref<"round" | "czar">("round")

const CZAR_TIMER_HIDE_SECONDS = 17
let timerStartTimeout: ReturnType<typeof setTimeout> | null = null

const timerPhases = new Set(["board", "czar"])
const shouldShowTimer = computed(() => timerPhases.has(props.phase))

function clearTimerTimeout() {
  if (!timerStartTimeout) return
  clearTimeout(timerStartTimeout)
  timerStartTimeout = null
}

function resetTimer() {
  timerRef.value?.pause()
  timerRef.value?.reset(0)
}

function getRemainingSeconds(expiresAt?: number, durationMs?: number) {
  const now = serverNow()
  const remainingMs = expiresAt ? Math.max(0, expiresAt - now) : Math.max(0, durationMs ?? 0)
  return { now, remainingMs, remainingSeconds: Math.ceil(remainingMs / 1000) }
}

const { setVisible: setTimerVisibility } = useSlideVisibility(timerWrapRef, { axis: "y", offset: -140 })

function startRoundTimer() {
  if (!props.roundStartedTick) return
  const { remainingSeconds } = getRemainingSeconds(props.roundTimerExpiresAt, props.roundTimerDurationMs)
  if (remainingSeconds <= 0) return
  timerMode.value = "round"
  timerRef.value?.start(remainingSeconds)
}

function startCzarTimer() {
  if (!props.roundStartedTick) return
  if (props.phaseTimerPhase !== "czar") return

  const durationMs = props.phaseTimerDurationMs ?? 0
  const expiresAt = props.phaseTimerExpiresAt ?? 0
  if (!durationMs || !expiresAt) return

  const { now } = getRemainingSeconds(expiresAt, durationMs)

  const startAt = expiresAt - durationMs
  const showAt = startAt + CZAR_TIMER_HIDE_SECONDS * 1000

  if (now < showAt) {
    setTimerVisibility(false)
    resetTimer()

    const delayMs = Math.max(0, showAt - now)
    timerStartTimeout = setTimeout(() => {
      timerStartTimeout = null
      const { remainingSeconds } = getRemainingSeconds(expiresAt, durationMs)
      if (remainingSeconds <= 0) return
      timerMode.value = "czar"
      setTimerVisibility(true)
      timerRef.value?.start(remainingSeconds)
    }, delayMs)

    return
  }

  const { remainingSeconds } = getRemainingSeconds(expiresAt, durationMs)
  if (remainingSeconds <= 0) return
  timerMode.value = "czar"
  setTimerVisibility(true)
  timerRef.value?.start(remainingSeconds)
}

function refreshTimer() {
  clearTimerTimeout()
  resetTimer()

  if (!shouldShowTimer.value) {
    setTimerVisibility(false)
    return
  }

  if (props.phase === "board") {
    setTimerVisibility(true)
    startRoundTimer()
    return
  }

  if (props.phase === "czar") startCzarTimer()
}

watch(
  () => [
    props.phase,
    props.roundStartedTick,
    props.roundTimerExpiresAt,
    props.roundTimerDurationMs,
    props.phaseTimerPhase,
    props.phaseTimerExpiresAt,
    props.phaseTimerDurationMs,
  ],
  () => refreshTimer(),
  { immediate: true }
)

onMounted(() => {
  if (timerWrapRef.value && !shouldShowTimer.value) {
    setTimerVisibility(false)
  }
})

onBeforeUnmount(() => {
  clearTimerTimeout()
})
</script>

<template>
  <div ref="timerWrapRef" class="relative">
    <div class="bg-[#2b0246] px-16 py-4 rounded-b-4xl border-2 border-black border-t-0">
      <CountdownTimer ref="timerRef" :initial-seconds="240" :auto-start="false" :mode="timerMode" />
    </div>

    <div
      v-if="(gameRound ?? 0) > 0"
      class="absolute top-0 left-full bg-white rounded-b-2xl border-2 border-b-4 border-black border-t-0 px-4 pt-2 pb-3 flex flex-col items-center gap-1"
    >
      <span class="font-black uppercase text-sm tracking-wide text-[#2b0246]">{{ $t('round') }}</span>
      <RoundDial :total="roundCount ?? 1" :current="gameRound ?? 1" class="w-20 h-20" />
    </div>
  </div>
</template>
