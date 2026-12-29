import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useLobbyStore, type LobbyListEntry } from '@/store/LobbyStore'

const REFRESH_MS = 5000

export function usePublicLobbies() {
    const lobby = useLobbyStore()
    const lobbies = ref<LobbyListEntry[]>([])
    const loading = ref(true)
    let refreshTimer: ReturnType<typeof setInterval> | null = null

    const refresh = async () => {
        try {
            lobbies.value = await lobby.fetchLobbyList()
        } catch {
            lobbies.value = []
        } finally {
            loading.value = false
        }
    }

    onMounted(() => {
        void refresh()
        refreshTimer = setInterval(refresh, REFRESH_MS)
    })

    onBeforeUnmount(() => {
        if (refreshTimer) clearInterval(refreshTimer)
    })

    return { lobbies, loading, refresh }
}
