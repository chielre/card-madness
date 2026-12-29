<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { useLobbyStore } from '@/store/LobbyStore'
import { useAudioStore } from '@/store/AudioStore'

import BaseButton from "@/components/ui/BaseButton.vue"
import GameHeaderActions from '@/components/game/GameHeaderActions.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import LobbyPlayerList from './lobby/LobbyPlayerList.vue'
import PackPicker from './lobby/PackPicker.vue'
import LobbySettingsPanel from './lobby/LobbySettingsPanel.vue'

import ReadyListModal from '@/components/modals/game/ReadyListModal.vue'
import PackInfoModal from '@/components/modals/PackInfoModal.vue'

const lobby = useLobbyStore()
const audio = useAudioStore()

const readyModalRef = ref<InstanceType<typeof ReadyListModal> | null>(null)
const packInfoModalRef = ref<InstanceType<typeof PackInfoModal> | null>(null)
const packPickerRef = ref<InstanceType<typeof PackPicker> | null>(null)

const selectedPackIds = computed(() => lobby.selectedPacks)

const startGame = async () => {
    if (!lobby.isHost) return
    await lobby.startGame()
}

const openPackInfo = (packId: string) => {
    packInfoModalRef.value?.open(packId)
}

const openReadyModal = () => {
    readyModalRef.value?.open()
}

const closeReadyModal = () => {
    readyModalRef.value?.close()
}

const resetLobbyUi = (opts?: { keepReadyModal?: boolean }) => {
    packPickerRef.value?.resetFilters()
    packInfoModalRef.value?.close()
    if (!opts?.keepReadyModal) {
        readyModalRef.value?.close()
    }
}

watch(selectedPackIds, (ids) => {
    if (!ids.length) audio.playLobby()
}, { immediate: true })

watch(
    () => lobby.phase,
    (phase, prev) => {
        if (phase === 'starting') {
            resetLobbyUi({ keepReadyModal: true })
            return
        }
        if (phase === 'lobby' || prev === 'starting') {
            resetLobbyUi()
        }
    }
)

watch(
    () => lobby.phaseTimeoutTick,
    () => {
        readyModalRef.value?.timeout()
    }
)

defineExpose({ openReadyModal, closeReadyModal })

</script>

<template>
    <section>


        <div class="flex flex-wrap justify-between items-center gap-4">

            <div class="p-4 flex-1 flex flex-wrap items-center gap-4">
                <AppLogo class="" :width="150" />
                <div class="flex gap-2 items-center">

                    <div class="border-2 border-b-4 border-black bg-white text-black  px-3 rounded-full font-bold"><span class="font-black">{{ lobby.players.length }}</span> {{ $t('players') }}</div>
                </div>
            </div>

            <GameHeaderActions />

        </div>
        <div class="flex flex-col lg:flex-row gap-6 mt-4 lg:mt-8 px-4 lg:px-0 pb-8 lg:pb-0">

            <LobbyPlayerList />

            <PackPicker ref="packPickerRef" @show-info="openPackInfo" />


            <div class="flex flex-col gap-4 w-full lg:w-88 shrink-0">

                <LobbySettingsPanel />


                <div v-if="lobby.isHost">
                    <BaseButton size="lg" class="w-full lg:w-auto" @click="startGame">{{ $t('start_game') }}</BaseButton>

                </div>
            </div>

        </div>


        <PackInfoModal ref="packInfoModalRef" />
        <ReadyListModal ref="readyModalRef" />



    </section>
</template>
