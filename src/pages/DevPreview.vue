<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import gsap from 'gsap'
import GameShell from '@/components/layout/GameShell.vue'
import { useAudioStore } from '@/store/AudioStore'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore } from '@/store/LobbyStore'
import { useUiStore } from '@/store/UiStore'
import { MAX_PREVIEW_PLAYERS, loadPreviewCards, startRoundTimer } from '@/dev/previewData'
import { findPreviewState, previewGroups, previewStates, type PreviewState } from '@/dev/previewStates'
import { usePreviewServer } from '@/dev/usePreviewServer'

const DEFAULT_PLAYERS = 5
const SKIP_SPEED = 20
const SOUND_KEY = 'cm_dev_sound'

const route = useRoute()
const router = useRouter()
const audio = useAudioStore()
const connection = useConnectionStore()
const lobby = useLobbyStore()
const ui = useUiStore()

const state = computed(() => findPreviewState(route.params.state))
const active = shallowRef<PreviewState | null>(null)
const players = computed(() => {
    const wanted = state.value?.players ?? (Number(route.query.players) || DEFAULT_PLAYERS)
    return Math.min(MAX_PREVIEW_PLAYERS, Math.max(1, wanted))
})
const toolbarVisible = ref(true)
const paused = ref(false)
const sound = ref(localStorage.getItem(SOUND_KEY) === '1')

const calls = new Set<gsap.core.Tween>()
let runId = 0

const wait = (seconds: number) => new Promise<void>((resolve) => {
    const call = gsap.delayedCall(seconds, () => {
        calls.delete(call)
        resolve()
    })
    calls.add(call)
})

const skip = async (seconds: number) => {
    gsap.globalTimeline.timeScale(SKIP_SPEED)
    await wait(seconds)
    gsap.globalTimeline.timeScale(1)
}

const setPaused = (value: boolean) => {
    paused.value = value
    gsap.globalTimeline.paused(value)
}

const setSound = (value: boolean) => {
    sound.value = value
    localStorage.setItem(SOUND_KEY, value ? '1' : '0')
    audio.setMusicEnabled(value)
    audio.setSfxEnabled(value)
}

const reset = () => {
    calls.forEach((call) => call.kill())
    calls.clear()
    setPaused(false)
    gsap.globalTimeline.timeScale(1)
    ui.closeSettings()
    ui.closeJoinLobby()
    if (ui.isConfirmOpen) ui.resolveConfirm(false)
    connection.isReconnecting = false
}

const show = async () => {
    const id = ++runId
    active.value = null
    reset()
    await nextTick()
    lobby.resetLobby()
    const next = state.value
    if (!next) return
    await loadPreviewCards()
    if (id !== runId) return

    const ctx = { players: players.value, wait, skip }
    next.seed?.(ctx)
    active.value = next
    await nextTick()
    // BoardTimer only reacts to timer changes that arrive after it is mounted.
    if (lobby.phase === 'board') startRoundTimer()
    await wait(0.1)
    if (id === runId) await next.run?.(ctx)
}

usePreviewServer(() => state.value, wait)

const go = (id: string) => router.push({ name: 'dev-preview', params: { state: id }, query: route.query })
const step = (delta: number) => {
    const index = previewStates.findIndex((item) => item.id === state.value?.id)
    void go(previewStates[(index + delta + previewStates.length) % previewStates.length].id)
}
const setPlayers = (count: number) => router.replace({ query: { ...route.query, players: count } })

const onKeydown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if ((event.target as HTMLElement).closest?.('input, select, textarea, [role="combobox"]')) return
    if (event.key === '[') step(-1)
    else if (event.key === ']') step(1)
    else if (event.key === 'r') void show()
    else if (event.key === 'p') setPaused(!paused.value)
    else if (event.key === 'h') toolbarVisible.value = !toolbarVisible.value
}

const PREVIEW_OF_ROUTE: Record<string, string> = { main: 'main', lobby: 'create-lobby', lobbies: 'lobbies', game: 'lobby-host' }

onBeforeRouteLeave(async (to) => {
    const target = PREVIEW_OF_ROUTE[String(to.name)]
    if (!target) return true
    if (target === 'main' && lobby.players.length && !(await lobby.confirmLeave())) return false
    return { name: 'dev-preview', params: { state: target } }
})

onMounted(() => {
    setSound(sound.value)
    window.addEventListener('keydown', onKeydown)
    watch([state, players], show, { immediate: true })
})

onBeforeUnmount(() => {
    runId += 1
    window.removeEventListener('keydown', onKeydown)
    reset()
    lobby.resetLobby()
    audio.setMusicEnabled(true)
    audio.setSfxEnabled(true)
})
</script>

<template>
    <div>
        <template v-if="active">
            <GameShell v-if="active.inGameShell">
                <component :is="active.component" v-bind="active.props" />
            </GameShell>
            <component :is="active.component" v-else v-bind="active.props" />
        </template>
        <p v-else-if="!state" class="p-8 text-title text-white text-outline-black">Onbekende preview: {{ route.params.state }}</p>

        <Teleport to="body">
            <div v-if="toolbarVisible" class="dev-toolbar fixed bottom-2 left-2 z-[200] flex items-center gap-1 rounded-lg bg-black/85 p-1 text-xs font-bold text-white">
                <RouterLink :to="{ name: 'dev' }" class="px-2 py-1 hover:text-yellow-300" title="Alle previews">Dev</RouterLink>
                <button class="px-2 py-1 cursor-pointer hover:text-yellow-300" title="Vorige ([)" @click="step(-1)">◀</button>
                <select class="w-44 rounded bg-white px-1 py-1 text-black" aria-label="Preview" :value="state?.id" @change="go(($event.target as HTMLSelectElement).value)">
                    <optgroup v-for="group in previewGroups" :key="group.title" :label="group.title">
                        <option v-for="item in group.states" :key="item.id" :value="item.id">{{ item.title }}</option>
                    </optgroup>
                </select>
                <button class="px-2 py-1 cursor-pointer hover:text-yellow-300" title="Volgende (])" @click="step(1)">▶</button>
                <button class="px-2 py-1 cursor-pointer hover:text-yellow-300" title="Opnieuw (r)" @click="show">Opnieuw</button>
                <button class="px-2 py-1 cursor-pointer hover:text-yellow-300" title="Animaties pauzeren (p)" @click="setPaused(!paused)">{{ paused ? 'Verder' : 'Pauze' }}</button>
                <label class="flex items-center gap-1 px-1">
                    Spelers
                    <input type="number" min="1" :max="MAX_PREVIEW_PLAYERS" class="w-11 rounded bg-white px-1 py-1 text-black" :value="players" :disabled="!!state?.players" @change="setPlayers(Number(($event.target as HTMLInputElement).value))" />
                </label>
                <button class="px-2 py-1 cursor-pointer hover:text-yellow-300" @click="setSound(!sound)">Geluid {{ sound ? 'aan' : 'uit' }}</button>
                <button class="px-2 py-1 cursor-pointer hover:text-yellow-300" title="Balk verbergen (h)" @click="toolbarVisible = false">✕</button>
            </div>
        </Teleport>
    </div>
</template>
