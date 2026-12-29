<script setup lang="ts">
import { useLobbyStore } from '@/store/LobbyStore'
import { useUiStore } from '@/store/UiStore'
import IconButton from '@/components/ui/IconButton.vue'

const lobby = useLobbyStore()
const ui = useUiStore()
</script>

<template>
    <div class="board__actions p-4 flex-1 flex items-center justify-end gap-4">
        <IconButton color="pink" icon="Cog" :label="$t('settings_title')" @click="ui.openSettings" />
        <IconButton color="pink" icon="Logout" :label="$t('leave_lobby_action')" @click="lobby.confirmLeaveLobby" />
    </div>
</template>
