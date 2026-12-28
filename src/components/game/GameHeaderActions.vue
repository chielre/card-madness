<script setup lang="ts">
import { useLobbyStore } from '@/store/LobbyStore'
import { useUiStore } from '@/store/UiStore'
import BaseButton from '@/components/ui/BaseButton.vue'

const lobby = useLobbyStore()
const ui = useUiStore()
</script>

<template>
    <div class="p-4 flex-1 flex items-center justify-end gap-4">
        <BaseButton size="md" color="pink" @click="ui.openSettings" icon="Cog"></BaseButton>
        <BaseButton size="md" color="pink" icon="Logout" :title="$t('leave_lobby_action')" :aria-label="$t('leave_lobby_action')" @click="lobby.confirmLeaveLobby"></BaseButton>
    </div>
</template>
