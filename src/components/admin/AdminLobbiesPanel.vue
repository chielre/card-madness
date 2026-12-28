<script setup lang="ts">
import { ref } from 'vue'
import Panel from '@/components/ui/Panel.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import TextInput from '@/components/ui/TextInput.vue'
import { DEFAULT_LOBBY_SETTINGS, LOBBY_SETTINGS_LIMITS, LOBBY_VISIBILITIES, type LobbyVisibility } from '@/types/lobbySettings'
import { formatTime } from '@/utils/format'
import type { AdminLobby } from '@/composables/useAdminConnection'

defineProps<{ lobbies: AdminLobby[] }>()
const emit = defineEmits<{
    create: [settings: { visibility: LobbyVisibility; maxPlayers: number }, password: string]
    close: [lobbyId: string]
    kick: [lobbyId: string, playerId: string]
}>()

const visibility = ref<LobbyVisibility>('public')
const maxPlayers = ref<number>(DEFAULT_LOBBY_SETTINGS.maxPlayers)
const password = ref('')

const visibilityOptions = LOBBY_VISIBILITIES.map((value) => ({ value, label: value }))
const maxPlayersOptions = Array.from(
    { length: LOBBY_SETTINGS_LIMITS.maxPlayersMax - LOBBY_SETTINGS_LIMITS.maxPlayersMin + 1 },
    (_, i) => ({ value: LOBBY_SETTINGS_LIMITS.maxPlayersMin + i, label: `${LOBBY_SETTINGS_LIMITS.maxPlayersMin + i}` }),
)

const submitCreate = () => {
    if (visibility.value === 'password' && !password.value) return
    emit('create', { visibility: visibility.value, maxPlayers: Number(maxPlayers.value) }, visibility.value === 'password' ? password.value : '')
    password.value = ''
}

const gameUrl = (lobbyId: string) => `${window.location.origin}${import.meta.env.BASE_URL}game/${lobbyId}`
</script>

<template>
    <Panel>
        <h2 class="text-2xl font-black mb-4">{{ $t('admin_lobbies') }}</h2>

        <form class="grid grid-cols-1 md:grid-cols-4 gap-3 items-end mb-6" @submit.prevent="submitCreate">
            <label class="font-bold text-sm">{{ $t('settings_visibility') }}
                <BaseSelect v-model="visibility" :options="visibilityOptions" name="admin-visibility" />
            </label>
            <label class="font-bold text-sm">{{ $t('settings_max_players') }}
                <BaseSelect v-model="maxPlayers" :options="maxPlayersOptions" name="admin-max-players" />
            </label>
            <label v-if="visibility === 'password'" class="font-bold text-sm">{{ $t('settings_password') }}
                <TextInput v-model="password" type="password" autocomplete="new-password" />
            </label>
            <BaseButton size="md" icon="Plus">{{ $t('admin_create_lobby') }}</BaseButton>
        </form>

        <p v-if="!lobbies.length" class="font-bold">{{ $t('admin_no_lobbies') }}</p>
        <ul class="space-y-4">
            <li v-for="lobby in lobbies" :key="lobby.lobbyId" class="border-4 border-black rounded-xl p-4">
                <div class="flex flex-wrap items-center gap-3">
                    <a :href="gameUrl(lobby.lobbyId)" target="_blank" rel="noopener" class="font-mono font-black text-xl underline">{{ lobby.lobbyId }}</a>
                    <span class="border-2 border-black rounded-full px-2 text-sm font-bold">{{ lobby.phase }}</span>
                    <span class="border-2 border-black rounded-full px-2 text-sm font-bold">{{ lobby.visibility }}</span>
                    <span class="text-sm font-bold">{{ lobby.players.length }}/{{ lobby.maxPlayers }}</span>
                    <span class="text-sm text-gray-600">{{ formatTime(lobby.createdAt) }}</span>
                    <BaseButton class="ml-auto" size="sm" color="pink" icon="Close" @click="emit('close', lobby.lobbyId)">{{ $t('admin_close_lobby') }}</BaseButton>
                </div>
                <ul class="mt-3 divide-y-2 divide-gray-200">
                    <li v-for="player in lobby.players" :key="player.id" class="flex items-center gap-3 py-1">
                        <span class="font-bold">{{ player.name }}</span>
                        <span v-if="player.id === lobby.host" class="text-xs font-black bg-yellow-300 rounded px-1">{{ $t('admin_host') }}</span>
                        <span v-if="player.isBot" class="text-xs font-black bg-gray-200 rounded px-1">bot</span>
                        <span class="font-mono text-xs text-gray-600">{{ player.id }}</span>
                        <span class="text-sm">{{ $t('points_short', { points: player.points }) }}</span>
                        <BaseButton class="ml-auto" size="sm" @click="emit('kick', lobby.lobbyId, player.id)">{{ $t('admin_kick') }}</BaseButton>
                    </li>
                </ul>
            </li>
        </ul>
    </Panel>
</template>
