<script setup lang="ts">
import { useRouter } from 'vue-router'
import Close from 'vue-material-design-icons/Close.vue'
import { useLobbyStore } from '@/store/LobbyStore'
import BaseButton from '@/components/ui/BaseButton.vue'

const lobby = useLobbyStore()
const router = useRouter()

const canKickPlayer = (playerId: string) => lobby.canCurrentPlayerKickPlayer(playerId)

const kickPlayer = async (playerId: string) => {
    if (!canKickPlayer(playerId)) return
    await lobby.kickPlayer(lobby.lobbyId, playerId)
}

const copyLobbyLink = async () => {
    const route = router.resolve({
        name: 'game',
        params: { id: lobby.lobbyId }
    })

    const url = new URL(route.href, window.location.origin)
    await navigator.clipboard.writeText(url.toString())
}
</script>

<template>
    <div class="w-100 bg-white border-4 border-b-8 rounded-xl border-black p-4 flex justify-between flex-col">
        <ul class="space-y-2">
            <li v-for="player in lobby.players" :key="player.id" class="group flex justify-between items-center gap-4 text-black text-2xl font-bold p-4 rounded-xl even:bg-gray-100">
                <div class="flex items-center gap-4">
                    <div class="inline-block w-6 h-6 border-3 border-white outline-3 outline-black bg-green-500 rounded-full"></div>
                    <div>{{ player.name }}</div>
                </div>
                <div class="flex items-center gap-4 ">
                    <div class="flex gap-4 opacity-0 group-hover:opacity-100">
                        <button v-if="canKickPlayer(player.id)" type="button" class="flex items-center justify-center w-10 h-10 hover:bg-gray-200 rounded-lg" @click.stop="kickPlayer(player.id)">
                            <Close />
                        </button>
                    </div>
                    <div v-if="player.id === lobby.host" class="text-sm font-black px-2 py-1 rounded-full bg-yellow-300 text-black border-4 border-b-8 border-black">
                        {{ $t('host') }}
                    </div>
                    <div v-else-if="player.id === lobby.currentPlayerId" class="text-sm font-black px-2 py-1 rounded-full bg-gray-200 text-black  border-4 border-b-8 border-black">
                        {{ $t("you") }}
                    </div>

                </div>

            </li>
        </ul>
        <div class="p-4 bg-gray-100 rounded-xl">


            <BaseButton class="w-full" size="sm" icon="ContentCopy" @click="copyLobbyLink">{{ $t('copy_link') }}</BaseButton>
        </div>
    </div>
</template>
