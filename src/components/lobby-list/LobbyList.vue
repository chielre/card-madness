<script setup lang="ts">
import LobbyListItem from '@/components/lobby-list/LobbyListItem.vue'
import type { LobbyListEntry } from '@/store/LobbyStore'

defineProps<{ lobbies: LobbyListEntry[] }>()
const emit = defineEmits<{ join: [lobbyId: string, password: string] }>()
</script>

<template>
    <ul v-if="lobbies.length" class="space-y-3">
        <LobbyListItem v-for="entry in lobbies" :key="entry.lobbyId" :entry="entry" @join="(id, password) => emit('join', id, password)" />
    </ul>
    <p v-else class="font-bold text-center py-4">{{ $t('lobby_list_empty') }}</p>
</template>
