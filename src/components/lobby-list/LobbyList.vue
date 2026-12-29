<script setup lang="ts">
import LobbyListItem from '@/components/lobby-list/LobbyListItem.vue'
import type { LobbyListEntry } from '@/store/LobbyStore'
import { listEnter, listLeave, popEnter, popLeave } from '@/utils/transitionHooks'

defineProps<{ lobbies: LobbyListEntry[]; loading?: boolean }>()
const emit = defineEmits<{ join: [lobbyId: string, password: string] }>()
</script>

<template>
    <TransitionGroup tag="ul" class="space-y-3" :css="false" @enter="listEnter" @leave="listLeave">
        <LobbyListItem v-for="entry in lobbies" :key="entry.lobbyId" :entry="entry" @join="(id, password) => emit('join', id, password)" />
    </TransitionGroup>
    <Transition :css="false" mode="out-in" @enter="popEnter" @leave="popLeave">
        <p v-if="loading" key="loading" class="font-bold text-center py-4">{{ $t('lobby_list_loading') }}</p>
        <p v-else-if="!lobbies.length" key="empty" class="font-bold text-center py-4">{{ $t('lobby_list_empty') }}</p>
    </Transition>
</template>
