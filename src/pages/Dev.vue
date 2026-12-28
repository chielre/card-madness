<script setup lang="ts">
import { onMounted, watch } from "vue"
import { useConnectionStore } from "@/store/ConnectionStore"
import { useLobbyStore } from "@/store/LobbyStore"
import GameRoomScreen from "@/components/screens/Game.vue"
import { isDev } from "@/utils/env"

const connection = useConnectionStore()
const lobby = useLobbyStore()


onMounted(() => {
    if (!isDev) return
    if (!connection.socketId) {
        watch(
            () => connection.socketId,
            (id) => {
                if (id) lobby.seedDevLobby(id)
            },
            { immediate: true }
        )
    } else {
        lobby.seedDevLobby(connection.socketId ?? "dev-host")
    }
})
</script>

<template>
    <GameRoomScreen v-if="isDev" />
</template>
