<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore, type LobbyListEntry } from '@/store/LobbyStore'
import BaseButton from '@/components/ui/BaseButton.vue'
import PageShell from '@/components/layout/PageShell.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import HomeButton from '@/components/layout/HomeButton.vue'
import Panel from '@/components/ui/Panel.vue'
import TextInput from '@/components/ui/TextInput.vue'
import LobbyList from '@/components/lobby-list/LobbyList.vue'
import { popEnter, popLeave } from '@/utils/transitionHooks'

const LIST_REFRESH_MS = 5000

const lobbyCode = ref('')
const errorMessage = ref('')
const lobbies = ref<LobbyListEntry[]>([])
const listLoading = ref(true)
const lobby = useLobbyStore()
const { t } = useI18n()
const connection = useConnectionStore()
const codeLength = computed(() => connection.rules?.limits.lobbyCodeLength)

let refreshTimer: ReturnType<typeof setInterval> | null = null

const refreshList = async () => {
    try {
        lobbies.value = await lobby.fetchLobbyList()
    } catch {
        lobbies.value = []
    } finally {
        listLoading.value = false
    }
}

onMounted(() => {
    void refreshList()
    refreshTimer = setInterval(refreshList, LIST_REFRESH_MS)
})

onBeforeUnmount(() => {
    if (refreshTimer) clearInterval(refreshTimer)
})

const joinListedLobby = (lobbyId: string, password: string) => {
    if (password) lobby.rememberJoinPassword(lobbyId, password)
    void lobby.goToGame(lobbyId)
}

const normalizeLobbyCode = (value: string) => value.replace(/\D/g, '').slice(0, codeLength.value)

const onLobbyCodeInput = (value: string) => {
    lobbyCode.value = normalizeLobbyCode(value)
    if (errorMessage.value) errorMessage.value = ''
}

async function submitLobbyCode() {
    const code = lobbyCode.value
    if (!code) return
    if (codeLength.value && code.length !== codeLength.value) {
        errorMessage.value = t("error_code_length", { length: codeLength.value })
        return
    }

    const exists = await lobby.checkLobbyExists(code)
    if (!exists) {
        errorMessage.value = t("error_lobby_not_found")
        return
    }

    await lobby.goToGame(code)
}

</script>

<template>
    <PageShell>
        <HomeButton />
        <div class="w-full max-w-2xl px-4">
            <AppLogo class="logo m-auto" />

            <Panel class="mt-4">
                <div class="flex items-center justify-between mb-4">
                    <h2 class="text-2xl font-black">{{ $t('lobby_list_title') }}</h2>
                    <BaseButton size="sm" @click="refreshList">{{ $t('lobby_list_refresh') }}</BaseButton>
                </div>
                <div class="max-h-[45vh] overflow-y-auto pr-1">
                    <LobbyList :lobbies="lobbies" :loading="listLoading" @join="joinListedLobby" />
                </div>
            </Panel>

            <Panel class="mt-4">
                <div class="text-black space-y-3">
                    <h2 class="text-xl font-black">{{ $t('lobby_list_code_title') }}</h2>
                    <form @submit.prevent="submitLobbyCode">
                        <TextInput :model-value="lobbyCode" @update:model-value="onLobbyCodeInput" inputmode="numeric" pattern="[0-9]*" :maxlength="codeLength" :placeholder="$t('lobby_code')" />
                    </form>
                    <Transition :css="false" @enter="popEnter" @leave="popLeave">
                        <p v-if="errorMessage" class="text-red-600">{{ errorMessage }}</p>
                    </Transition>
                </div>
            </Panel>
            <div class="flex ">
                <BaseButton @click="submitLobbyCode" class="mt-4 flex-1" size="md">{{ $t('join_with_code') }}</BaseButton>
            </div>
        </div>
    </PageShell>
</template>
