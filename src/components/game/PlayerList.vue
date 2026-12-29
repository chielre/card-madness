<script setup lang="ts">
import { cssAttr } from "@/utils/dom"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import gsap from "gsap"
import Crown from "vue-material-design-icons/Crown.vue"

import { useLobbyStore } from "@/store/LobbyStore"
import { sortByPoints } from "@/utils/players"
import { useSlideVisibility } from "@/composables/useSlideVisibility"
import { killTweensWithin } from "@/utils/gsap"
import Badge from "@/components/ui/Badge.vue"
import IconButton from "@/components/ui/IconButton.vue"

const lobby = useLobbyStore()

const listWrapRef = ref<HTMLElement | null>(null)
const listRef = ref<HTMLElement | null>(null)
const czarTokenRef = ref<HTMLElement | null>(null)

const currentCzarId = computed(() => lobby.currentRound?.cardSelector?.player ?? null)

const listPhases = new Set(["board", "czar", "czar-result"])
const shouldShowList = computed(() => listPhases.has(lobby.phase))
const displayPlayers = computed(() => sortByPoints(lobby.players))

const selectedPlayerIds = computed(() => {
  const entries = lobby.currentRound?.playerSelectedCards ?? []
  return new Set(entries.map((entry) => entry.playerId))
})

function getPlayerStatusClass(player: { id: string }) {
  if (lobby.isPlayerCzar(player.id)) return "bg-yellow-500"
  if (lobby.phase !== "board") return "bg-gray-400"
  return selectedPlayerIds.value.has(player.id) ? "bg-green-500" : "bg-gray-400"
}

const { setVisible: setListVisibility } = useSlideVisibility(listWrapRef, { axis: "x", offset: -60 })

function getCzarTokenTarget() {
  if (!listRef.value || !currentCzarId.value) return null
  return listRef.value.querySelector(`[data-player-dot="${cssAttr(currentCzarId.value)}"]`) as HTMLElement | null
}

function placeCzarToken(animate = false) {
  const tokenEl = czarTokenRef.value
  const listEl = listRef.value
  const tokenTargetEl = getCzarTokenTarget()
  if (!tokenEl || !listEl || !tokenTargetEl) return

  const targetRect = tokenTargetEl.getBoundingClientRect()
  const tokenRect = tokenEl.getBoundingClientRect()

  const listRect = listEl.getBoundingClientRect()
  const zoom = listEl.currentCSSZoom ?? 1
  const targetX = (targetRect.right - listRect.left) / zoom + 8
  const targetY = (targetRect.top - listRect.top + targetRect.height / 2) / zoom

  gsap.set(tokenEl, { xPercent: 0, yPercent: -50 })
  if (!animate) {
    gsap.set(tokenEl, { x: targetX, y: targetY, rotate: 0 })
    return
  }

  gsap.killTweensOf(tokenEl)
  gsap.set(tokenEl, { y: targetY, rotate: 0 })

  gsap.timeline()
    .to(tokenEl, { x: targetX - 28, duration: 0.2, ease: "power1.inOut" })
    .to(tokenEl, { x: targetX + (tokenRect.width / zoom - 16), duration: 0.4, ease: "power2.inOut" }, 1)
    .to(tokenEl, { x: targetX, duration: 0.2, ease: "power2.inOut" }, 2)
}

function handleResize() {
  placeCzarToken(false)
}

async function kickPlayer(playerId: string) {
  if (!lobby.canCurrentPlayerKickPlayer(playerId)) return
  await lobby.kickPlayer(lobby.lobbyId, playerId)
}

function flashSwapFlag(playerId: string | null) {
  if (!playerId || !listRef.value) return
  const el = listRef.value.querySelector(`[data-swap-card="${cssAttr(playerId)}"]`) as HTMLElement | null
  if (!el) return

  gsap.killTweensOf(el)
  gsap.timeline()
    .set(el, { transformOrigin: "left center" })
    .fromTo(
      el,
      { autoAlpha: 0, x: -12, scale: 0.7 },
      { autoAlpha: 1, x: 0, scale: 1, duration: 0.35, ease: "back.out(2)" }
    )
    .to(el, { autoAlpha: 0, x: -12, scale: 0.7, duration: 0.3, ease: "power2.in" }, "+=2.2")
}

watch(
  () => lobby.phase,
  () => {
    if (!shouldShowList.value) {
      setListVisibility(false)
      return
    }
    setListVisibility(true)
  },
  { immediate: true }
)

watch(
  () => lobby.players.map((player) => player.id),
  () => nextTick(() => placeCzarToken(false)),
  { immediate: true }
)

let hasPlacedCzar = false
watch(
  () => currentCzarId.value,
  (nextId, prevId) => {
    if (!nextId) return
    nextTick(() => placeCzarToken(hasPlacedCzar && nextId !== prevId))
    hasPlacedCzar = true
  },
  { immediate: true }
)

watch(
  () => lobby.players.length,
  () => nextTick(() => placeCzarToken(false))
)

watch(
  () => lobby.cardSwappedTick,
  (tick) => {
    if (!tick) return
    flashSwapFlag(lobby.lastSwappedPlayerId)
  }
)

onMounted(() => {
  if (listWrapRef.value && !shouldShowList.value) {
    setListVisibility(false)
  }

  window.addEventListener("resize", handleResize)
})

onBeforeUnmount(() => {
  window.removeEventListener("resize", handleResize)
  killTweensWithin(listWrapRef.value)
})
</script>

<template>
  <div ref="listWrapRef" class="player-list absolute left-0 translate-y-[-50%] flex gap-2">
    <div v-show="currentCzarId" ref="czarTokenRef" class="czar-token ">
      CZAR
    </div>
    <div ref="listRef" class="player-list__panel relative bg-white border-4 border-b-8 border-l-0 rounded-xl rounded-l-none border-black p-2 text-black z-10">


      <ul class="player-list__rows space-y-2">
        <li v-for="player in displayPlayers" :key="player.id" class="group flex justify-between items-center gap-4 text-black text-xl font-bold p-2 rounded-xl even:bg-gray-100">
          <div class="relative flex items-center gap-4">
            <div v-if="lobby.isPlayerCzar(player.id)" class="inline-flex items-center justify-center w-4 h-4 text-yellow-500" :data-player-dot="player.id">
              <Crown :size="18" />
            </div>
            <div v-else class="inline-block w-4 h-4 border-3 border-white outline-2 outline-black rounded-full" :class="getPlayerStatusClass(player)" :data-player-dot="player.id"></div>
            <div class="max-w-32 truncate" :title="player.name">{{ player.name }}</div>
            <div
              :data-swap-card="player.id"
              class="swap-flag absolute left-full top-1/2 -translate-y-1/2 ml-3 whitespace-nowrap text-xs font-black uppercase px-2 py-1 rounded-lg bg-red-500 text-white border-2 border-b-4 border-black pointer-events-none z-20"
              style="opacity: 0"
            >
              Kaart gewisseld (−1)
            </div>
          </div>

          <div class="flex items-center gap-3">
            <IconButton v-if="lobby.canCurrentPlayerKickPlayer(player.id)" variant="ghost" size="sm" icon="Close" :label="$t('kick_player')" @click.stop="kickPlayer(player.id)" />
            <Badge color="purple" size="md">{{ $t('points_short', { points: player.points ?? 0 }) }}</Badge>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>
