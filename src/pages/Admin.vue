<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useUiStore } from '@/store/UiStore'
import { useAdminConnection } from '@/composables/useAdminConnection'
import Panel from '@/components/ui/Panel.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import TextInput from '@/components/ui/TextInput.vue'
import AdminServerPanel from '@/components/admin/AdminServerPanel.vue'
import AdminLobbiesPanel from '@/components/admin/AdminLobbiesPanel.vue'
import AdminSocketsPanel from '@/components/admin/AdminSocketsPanel.vue'
import type { LobbyVisibility } from '@/types/lobbySettings'

const { t } = useI18n()
const ui = useUiStore()
const admin = useAdminConnection()
const { status, overview } = admin

const tokenInput = ref('')
const notice = ref('')

onMounted(() => {
    if (admin.token.value) admin.connect()
})

const submitToken = () => {
    if (tokenInput.value) admin.connect(tokenInput.value.trim())
    tokenInput.value = ''
}

const report = (res: { error?: string }, success: string) => {
    notice.value = res?.error ? t('admin_action_failed', { error: res.error }) : success
}

const confirm = (message: string) => ui.confirmActionAsync({
    title: t('admin_confirm_title'),
    message,
    confirmText: t('ok'),
    cancelText: t('close'),
    destructive: true,
})

const createLobby = async (settings: { visibility: LobbyVisibility; maxPlayers: number }, password: string) => {
    const res = await admin.createLobby(settings, password)
    const lobbyId = (res as { lobby?: { lobbyId: string } }).lobby?.lobbyId ?? ''
    report(res, t('admin_lobby_created', { lobbyId }))
}

const closeLobby = async (lobbyId: string) => {
    if (!(await confirm(t('admin_confirm_close', { lobbyId })))) return
    report(await admin.closeLobby(lobbyId), t('admin_lobby_closed', { lobbyId }))
}

const kickPlayer = async (lobbyId: string, playerId: string) => {
    report(await admin.kickPlayer(lobbyId, playerId), t('admin_player_kicked'))
}

const clearCaches = async () => report(await admin.clearCaches(), t('admin_caches_cleared'))

const freeMemory = async () => report(await admin.freeMemory(), t('admin_memory_freed'))

const restart = async () => {
    if (!(await confirm(t('admin_confirm_restart')))) return
    report(await admin.restart(), t('admin_restarting'))
}
</script>

<template>
    <div class="page-main min-h-screen px-4 py-10">
        <div class="bg-noise"></div>
        <div class="bg-grid"></div>

        <div class="relative max-w-5xl mx-auto space-y-6 text-black">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <h1 class="text-4xl font-black text-white text-outline-black">{{ $t('admin_title') }}</h1>
                <div v-if="admin.token.value" class="flex items-center gap-3">
                    <span class="bg-white border-2 border-black rounded-full px-3 py-1 font-bold text-sm">{{ $t(`admin_status_${status}`) }}</span>
                    <BaseButton size="sm" color="pink" @click="admin.forgetToken">{{ $t('admin_forget_token') }}</BaseButton>
                </div>
            </div>

            <Panel v-if="status !== 'connected' && status !== 'offline'">
                <form class="space-y-3" @submit.prevent="submitToken">
                    <h2 class="text-2xl font-black">{{ $t('admin_token') }}</h2>
                    <p class="text-sm text-gray-600">{{ $t('admin_token_description') }}</p>
                    <TextInput v-model="tokenInput" type="password" autocomplete="current-password" :placeholder="$t('admin_token')" />
                    <p v-if="status === 'refused'" class="text-red-600 font-bold">{{ $t('admin_token_refused') }}</p>
                    <BaseButton size="md">{{ $t('admin_connect') }}</BaseButton>
                </form>
            </Panel>

            <p v-if="notice" class="bg-white border-4 border-black rounded-xl px-4 py-2 font-bold">{{ notice }}</p>

            <template v-if="overview">
                <AdminServerPanel :stats="overview.stats" @clear-caches="clearCaches" @free-memory="freeMemory" @restart="restart" />
                <AdminLobbiesPanel :lobbies="overview.lobbies" @create="createLobby" @close="closeLobby" @kick="kickPlayer" />
                <AdminSocketsPanel :sockets="overview.sockets" />
            </template>
        </div>
    </div>
</template>
