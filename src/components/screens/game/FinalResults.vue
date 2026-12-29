<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import gsap from "gsap"
import { useLobbyStore } from "@/store/LobbyStore"
import { useAudioStore } from "@/store/AudioStore"
import { sortByPoints } from "@/utils/players"
import BaseButton from "@/components/ui/BaseButton.vue"
import PodiumCard from "@/components/game/PodiumCard.vue"

const lobby = useLobbyStore()
const audioStore = useAudioStore()

const resultsWrapRef = ref<HTMLElement | null>(null)
const throneFirstCmp = ref<InstanceType<typeof PodiumCard> | null>(null)
const throneSecondCmp = ref<InstanceType<typeof PodiumCard> | null>(null)
const throneThirdCmp = ref<InstanceType<typeof PodiumCard> | null>(null)
const throneFirstRef = computed<HTMLElement | null>(() => throneFirstCmp.value?.$el ?? null)
const throneSecondRef = computed<HTMLElement | null>(() => throneSecondCmp.value?.$el ?? null)
const throneThirdRef = computed<HTMLElement | null>(() => throneThirdCmp.value?.$el ?? null)
const listRef = ref<HTMLElement | null>(null)
const backButtonRef = ref<HTMLElement | null>(null)
const showBackButton = ref(false)

let resultsTl: gsap.core.Timeline | null = null
let backButtonTimer: number | null = null

const sortedPlayers = computed(() => sortByPoints(lobby.players))
const showSecondaryThrones = computed(() => sortedPlayers.value.length >= 3)
const firstPlayer = computed(() => sortedPlayers.value[0] ?? null)
const secondPlayer = computed(() => (showSecondaryThrones.value ? sortedPlayers.value[1] : null))
const thirdPlayer = computed(() => (showSecondaryThrones.value ? sortedPlayers.value[2] : null))
const remainingPlayers = computed(() => sortedPlayers.value.slice(showSecondaryThrones.value ? 3 : 1))
const canReturnToLobby = computed(() => lobby.isHost)

function clearBackButtonTimer() {
  if (backButtonTimer !== null) {
    window.clearTimeout(backButtonTimer)
    backButtonTimer = null
  }
}

function resetResultsAnimation() {
  resultsTl?.kill()
  resultsTl = null
  showBackButton.value = false
  clearBackButtonTimer()
}

function setInitialResultsState() {
  const thrones = [throneFirstRef.value, throneSecondRef.value, throneThirdRef.value].filter(Boolean)
  const listItems = listRef.value ? Array.from(listRef.value.querySelectorAll("li")) : []
  gsap.set(thrones, { autoAlpha: 0, y: 80, scale: 0.96 })
  gsap.set(listItems, { autoAlpha: 0, y: 16 })
  if (backButtonRef.value) gsap.set(backButtonRef.value, { autoAlpha: 0, y: 16 })
}

function startResultsAnimation() {
  resetResultsAnimation()
  setInitialResultsState()

  resultsTl = gsap.timeline()
  if (throneFirstRef.value) {
    resultsTl.fromTo(
      throneFirstRef.value,
      { autoAlpha: 0, y: 120, scale: 0.88, rotate: -6 },
      { autoAlpha: 1, y: 0, scale: 1, rotate: 0, duration: 0.9, ease: "elastic.out(1, 0.55)" },
      0
    )
  }

  if (showSecondaryThrones.value) {
    if (throneSecondRef.value) {
      resultsTl.fromTo(
        throneSecondRef.value,
        { autoAlpha: 0, y: 110, scale: 0.9, rotate: 5 },
        { autoAlpha: 1, y: 0, scale: 1, rotate: 0, duration: 0.8, ease: "elastic.out(1, 0.6)" },
        0.25
      )
    }
    if (throneThirdRef.value) {
      resultsTl.fromTo(
        throneThirdRef.value,
        { autoAlpha: 0, y: 110, scale: 0.9, rotate: -5 },
        { autoAlpha: 1, y: 0, scale: 1, rotate: 0, duration: 0.8, ease: "elastic.out(1, 0.6)" },
        0.35
      )
    }
  }

  const listItems = listRef.value ? Array.from(listRef.value.querySelectorAll("li")) : []
  if (listItems.length) {
    resultsTl.to(
      listItems,
      { autoAlpha: 1, y: 0, duration: 0.4, ease: "power2.out", stagger: 0.06 },
      showSecondaryThrones.value ? 0.75 : 0.6
    )
  }

  backButtonTimer = window.setTimeout(() => {
    showBackButton.value = true
    nextTick(() => {
      if (backButtonRef.value) {
        gsap.to(backButtonRef.value, { autoAlpha: 1, y: 0, duration: 0.4, ease: "power2.out" })
      }
    })
  }, 5000)
}

async function onReturnToLobby() {
  if (!canReturnToLobby.value) return
  await lobby.returnToLobby()
}

watch(
  () => lobby.phase,
  (phase) => {
    if (phase !== "results") {
      resetResultsAnimation()
      return
    }
    audioStore.playGameEnd()
    nextTick(() => startResultsAnimation())
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  resetResultsAnimation()
})
</script>

<template>
  <section class="relative min-h-screen flex items-center justify-center px-8">
    <div ref="resultsWrapRef" class="w-full max-w-6xl mx-auto bg-white border-4 border-b-8 rounded-2xl border-black p-8 text-black">
      <h2 class="text-3xl font-black">{{ $t('results') }}</h2>
      <p class="mt-2 text-lg">{{ $t('final_standings') }}</p>

      <div
        class="mt-8 grid gap-6 items-end"
        :class="showSecondaryThrones ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1'"
      >
        <PodiumCard v-if="firstPlayer" ref="throneFirstCmp" :rank="1" :name="firstPlayer.name" :points="firstPlayer.points ?? 0" />
        <PodiumCard v-if="secondPlayer" ref="throneSecondCmp" :rank="2" :name="secondPlayer.name" :points="secondPlayer.points ?? 0" />
        <PodiumCard v-if="thirdPlayer" ref="throneThirdCmp" :rank="3" :name="thirdPlayer.name" :points="thirdPlayer.points ?? 0" />
      </div>

      <div class="mt-8">
        <h3 class="text-xl font-black">{{ $t('other_players') }}</h3>
        <ul ref="listRef" class="mt-4 space-y-2">
          <li
            v-for="player in remainingPlayers"
            :key="player.id"
            class="flex items-center justify-between gap-4 rounded-xl border-2 border-b-4 border-black px-4 py-3"
          >
            <div class="text-xl font-black">{{ player.name }}</div>
            <div class="text-lg font-bold">{{ $t('points_short', { points: player.points ?? 0 }) }}</div>
          </li>
          <li v-if="!remainingPlayers.length" class="text-sm font-bold text-gray-600">
            {{ $t('no_other_players') }}
          </li>
        </ul>
      </div>

      <div v-show="showBackButton" ref="backButtonRef" class="mt-8 flex justify-center">
        <BaseButton size="lg" :disabled="!canReturnToLobby" @click="onReturnToLobby">
          {{ $t('back_to_lobby') }}
        </BaseButton>
      </div>
    </div>
  </section>
</template>
