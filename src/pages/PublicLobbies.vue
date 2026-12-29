<script setup lang="ts">
import { useLobbyStore } from '@/store/LobbyStore'
import BaseButton from '@/components/ui/BaseButton.vue'
import PageShell from '@/components/layout/PageShell.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import HomeButton from '@/components/layout/HomeButton.vue'
import Panel from '@/components/ui/Panel.vue'
import LobbyList from '@/components/lobby-list/LobbyList.vue'
import { usePublicLobbies } from '@/composables/usePublicLobbies'

const lobby = useLobbyStore()
const { lobbies, loading, refresh } = usePublicLobbies()

const joinListedLobby = (lobbyId: string, password: string) => {
    if (password) lobby.rememberJoinPassword(lobbyId, password)
    void lobby.goToGame(lobbyId)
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
                    <BaseButton size="sm" @click="refresh">{{ $t('lobby_list_refresh') }}</BaseButton>
                </div>
                <div class="max-h-[60vh] overflow-y-auto pr-1">
                    <LobbyList :lobbies="lobbies" :loading="loading" @join="joinListedLobby" />
                </div>
            </Panel>
        </div>
    </PageShell>
</template>
