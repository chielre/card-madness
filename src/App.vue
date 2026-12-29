<script setup lang="ts">
import { watch, onMounted, computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useAudioStore } from '@/store/AudioStore'
import { useLobbyStore } from '@/store/LobbyStore'
import { useUiStore } from '@/store/UiStore'
import { devFlag, flag } from '@/utils/env'
import { onPageEnter, onPageLeave } from '@/utils/pageTransition'

import SettingsModal from '@/components/modals/SettingsModal.vue'
import ConfirmModal from '@/components/modals/ConfirmModal.vue'

import LoadingPage from '@/components/screens/app/Loading.vue'
import IntroSplash from '@/components/screens/app/IntroSplash.vue'
import ConnectionError from '@/pages/ConnectionError.vue'

const connection = useConnectionStore()
const audio = useAudioStore()
const lobby = useLobbyStore()
const ui = useUiStore()
const router = useRouter()
const { t } = useI18n()

const isConnecting = computed(() => connection.isConnecting)
const isConnected = computed(() => connection.isConnected)

const hasJoined = computed(() =>
    lobby.players.some((p) => p.id === connection.playerId)
)


const firstInteracted = ref(false)
const introCompleted = ref(false)
const isPreloadingAudio = ref(false)
const preloadProgress = ref(0)
const preloadTotal = ref(1)

const shouldSkipMusicPreload = computed(() => devFlag('DEV_SKIP_MUSIC_PRELOAD'))
const shouldSkipMakerIntro = computed(() => flag('SKIP_MAKER_INTRO'))
const showIntro = computed(() =>
    !shouldSkipMusicPreload.value &&
    !firstInteracted.value &&
    (!introCompleted.value || isConnecting.value || isConnected.value)
)

const enableAudioSession = () => {
    firstInteracted.value = true
    isPreloadingAudio.value = false
    watch(() => hasJoined.value, (joined) => {
        if (!isConnected.value) return

        if (joined) audio.playLobby()
        else audio.playMain()
    },
        { immediate: true }
    )
}

const onFirstInteraction = async () => {
    if (firstInteracted.value || isPreloadingAudio.value) return
    if (shouldSkipMusicPreload.value) {
        enableAudioSession()
        return
    }
    isPreloadingAudio.value = true
    preloadProgress.value = 0
    preloadTotal.value = 1

    await audio.preloadAllAudioWithProgress((loaded, total) => {
        preloadProgress.value = loaded
        preloadTotal.value = total || 1
    })

    enableAudioSession()

}

const leaveAbandonedLobby = async () => {
    await router.isReady()
    const lobbyId = connection.sessionLobbyId
    if (lobbyId && router.currentRoute.value.params.id !== lobbyId) void lobby.leaveLobby(lobbyId)
}

watch(isConnected, (connected) => { if (connected) void leaveAbandonedLobby() })

let packsNoticeShown = false
watch(() => isConnected.value && !showIntro.value && connection.outdatedPacks.length > 0, async (outdated) => {
    if (!outdated || packsNoticeShown) return
    packsNoticeShown = true
    const reload = await ui.confirmActionAsync({
        title: t('packs_outdated_title'),
        message: t('packs_outdated_message'),
        confirmText: t('refresh'),
        cancelText: t('close'),
    })
    if (reload) window.location.reload()
})

onMounted(() => {
    if (shouldSkipMusicPreload.value) {
        watch(() => isConnected.value, (connected) => {
            if (!connected) return
            if (firstInteracted.value || isPreloadingAudio.value) return
            enableAudioSession()
        }, { immediate: true })
    }
    connection.connect()
})
</script>

<template>
    <IntroSplash
        v-if="showIntro"
        :is-connecting="isConnecting"
        :is-connected="isConnected"
        :is-preloading-audio="isPreloadingAudio"
        :preload-progress="preloadProgress"
        :preload-total="preloadTotal"
        :skip-maker-intro="shouldSkipMakerIntro"
        @complete="introCompleted = true"
        @play="onFirstInteraction"
    />
    <LoadingPage v-else-if="isConnecting" />
    <ConnectionError v-else-if="!isConnected && !connection.isReconnecting" />

    <main v-else class="flex-1 min-h-screen overflow-hidden">
        <RouterView v-slot="{ Component }">
            <Transition :css="false" mode="out-in" @enter="onPageEnter" @leave="onPageLeave">
                <component :is="Component" />
            </Transition>
        </RouterView>
        <SettingsModal />
        <ConfirmModal />
        <div v-if="connection.isReconnecting" role="status" class="fixed top-4 left-1/2 -translate-x-1/2 z-[100] bg-white text-black font-bold border-4 border-black rounded-xl px-5 py-2">
            {{ $t('reconnecting') }}
        </div>

    </main>



</template>
