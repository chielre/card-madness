<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { Socket } from 'socket.io-client'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore } from '@/store/LobbyStore'
import type { RoundState, WhiteCard } from '@/store/LobbyStore'
import { useAudioStore } from '@/store/AudioStore'
import { useUiStore } from '@/store/UiStore'
import type { LobbySettingsInput } from '@/types/lobbySettings'
import { loadCards } from '@/utils/cards'
import { resolvePacks } from '@/utils/packs'

import GameShell from '@/components/layout/GameShell.vue'
import JoinScreen from '@/components/screens/Join.vue'
import GameScreen from '@/components/screens/Game.vue'

const route = useRoute()
const router = useRouter()
const connection = useConnectionStore()
const lobby = useLobbyStore()
const audio = useAudioStore()
const ui = useUiStore()
const { t, locale } = useI18n()

const nameInput = ref('')
const passwordInput = ref(lobby.takeJoinPassword(route.params.id as string))
const passwordRequired = ref(false)
const isLoading = ref(true)
const errorMessage = ref('')

let readyMap = new Map<string, boolean>()
let readyMapInitialized = false

let socket: Socket | null = connection.getSocketSafe()
let disposed = false
let kicked = false
let leaveConfirmed = false

const lobbyId = route.params.id as string

const players = computed(() => lobby.players)
const hasJoined = computed(() => {
    const playerId = connection.playerId
    if (!playerId) return false
    return !!players.value.find((p) => p.id === playerId)
})
const shouldSkipName = computed(() => !!connection.dev?.skipName)

const CARDS_WAIT_MS = 4000

const loadLobbyCards = () =>
    loadCards(lobby.selectedPacks.length ? lobby.selectedPacks : resolvePacks().map((pack) => pack.id))

watch([() => lobby.selectedPacks, resolvePacks, locale], () => { if (hasJoined.value) void loadLobbyCards() })
watch(hasJoined, (joined) => { if (joined) void loadLobbyCards() })

const roomNotFound = () => {
    return router.replace({
        name: 'main',
        state: { error: 'room_not_found' }
    })
}

const updateReadyMap = (players: { id: string; ready?: boolean }[]) => {
    readyMap = new Map(players.map((p) => [p.id, !!p.ready]))
    readyMapInitialized = true
}

const loadPlayers = async () => {
    try {
        socket = await connection.ensureSocket()
        const res = await lobby.fetchState(lobbyId)
        if (disposed) return
        if (res?.error) {
            const info = await lobby.fetchLobbyInfo(lobbyId)
            const exists = !!info || await lobby.checkLobbyExists(lobbyId)
            if (disposed) return
            if (!exists) return roomNotFound()
            passwordRequired.value = !!info?.passwordRequired
        } else {
            await Promise.race([loadLobbyCards(), new Promise((resolve) => setTimeout(resolve, CARDS_WAIT_MS))])
            if (disposed) return
        }
        updateReadyMap(lobby.players)
    } catch (e) {
        errorMessage.value = e instanceof Error ? e.message : t('error_load_players')
    } finally {
        isLoading.value = false
    }
}

const JOIN_ERRORS: Record<string, string> = {
    lobby_closed: 'error_lobby_closed',
    name_too_long: 'error_name_too_long',
    lobby_full: 'error_lobby_full',
    kicked: 'error_kicked',
    rate_limited: 'error_rate_limited',
    server_full: 'error_server_full',
    password_required: 'error_password_required',
    wrong_password: 'error_wrong_password',
}

const joinWithName = async () => {
    if (!shouldSkipName.value && !nameInput.value.trim()) return
    try {
        const password = passwordRequired.value ? passwordInput.value : undefined
        const res = await lobby.joinLobby(lobbyId, nameInput.value.trim(), locale.value, password)
        if (res?.error === 'not_found') return roomNotFound()
        if (res?.error === 'password_required') passwordRequired.value = true
        if (res?.error && JOIN_ERRORS[res.error]) {
            errorMessage.value = t(JOIN_ERRORS[res.error], { max: connection.rules?.limits.nameMaxLength ?? '' })
            return
        }
        errorMessage.value = ''
    } catch (e) {
        errorMessage.value = e instanceof Error ? e.message : t('error_join_failed')
    }
}

type PlayerPayload = Parameters<typeof lobby.setPlayers>[0][number]
type RoundPayload = { currentRound: RoundState | null; roundNumber?: number | null; gameRound?: number | null }

const applyRoundPayload = (payload: RoundPayload) => {
    lobby.setCurrentRound(payload.currentRound)
    if (payload.roundNumber === null) lobby.setCurrentRoundNumber(null)
    else if (typeof payload.roundNumber === 'number') lobby.setCurrentRoundNumber(payload.roundNumber)
    if (payload.gameRound !== undefined) lobby.setCurrentGameRound(payload.gameRound)
}

let phaseSyncInFlight = false
let phaseSyncQueued = false
const activeRoundPhases = new Set(["board", "czar", "czar-result"])

const schedulePhaseSync = async (nextPhase: string) => {
    const shouldSyncLobbyReset = nextPhase === 'lobby'
    const needsRound = activeRoundPhases.has(nextPhase) && !lobby.currentRound
    const needsPlayer = !lobby.currentPlayer
    if (!needsRound && !needsPlayer && !shouldSyncLobbyReset) return
    if (phaseSyncInFlight) {
        phaseSyncQueued = true
        return
    }
    phaseSyncInFlight = true
    try {
        await lobby.fetchState(lobbyId)
    } finally {
        phaseSyncInFlight = false
        if (phaseSyncQueued && !disposed) {
            phaseSyncQueued = false
            void schedulePhaseSync(nextPhase)
        }
    }
}

const serverHandlers: Record<string, (payload: any) => void> = {
    'room:player-joined': (payload: PlayerPayload) => lobby.addPlayer(payload),
    'room:player-left': (payload: { id: string; players?: PlayerPayload[] }) => {
        if (payload.players) lobby.setPlayers(payload.players)
        else lobby.removePlayer(payload.id)
    },
    'room:player-cards-updated': (payload: { cards: WhiteCard[] }) => lobby.setCurrentPlayerCards(payload.cards),
    'room:host-changed': (payload: { hostId: string }) => { lobby.host = payload.hostId },
    'room:players-changed': (payload: { players?: PlayerPayload[] }) => {
        if (!payload.players) return
        if (readyMapInitialized) {
            payload.players.forEach((player) => {
                const wasReady = readyMap.get(player.id) ?? false
                if (!wasReady && !!player.ready) audio.playReadySwoosh()
            })
        }
        updateReadyMap(payload.players)
        lobby.setPlayers(payload.players)
    },
    'room:phase-changed': (payload: { phase: string }) => {
        if (!payload.phase) return
        lobby.setPhase(payload.phase)
        schedulePhaseSync(payload.phase)
    },
    'room:phase-timer': (payload: { phase: string; durationMs?: number; expiresAt?: number }) => {
        if (!payload?.phase) return
        lobby.setPhaseTimer(payload.phase, payload.durationMs, payload.expiresAt)
    },
    'room:phase-timeout': (payload: { phase: string }) => {
        if (payload.phase) lobby.markPhaseTimeout()
    },
    'room:kicked': (payload: { lobbyId?: string }) => {
        if (payload?.lobbyId && payload.lobbyId !== lobbyId) return
        kicked = true
        ui.confirmAction({
            title: t('kicked_title'),
            message: t('kicked_message'),
            confirmText: t('ok'),
            cancelText: t('close'),
        })
        router.replace({ name: 'main' })
    },
    'room:settings-updated': (payload: { settings?: LobbySettingsInput }) => lobby.setLobbySettings(payload?.settings),
    'packs:updated': (payload: { packs: string[] }) => lobby.setPacks(payload.packs),

    'board:round-updated': (payload: RoundPayload) => applyRoundPayload(payload),
    'board:round-started': (payload: RoundPayload & { durationMs?: number; expiresAt?: number }) => {
        applyRoundPayload(payload)
        lobby.setRoundTimer(payload.durationMs, payload.expiresAt)
        lobby.resetCzarRating()
        lobby.markRoundStarted()
        audio.playRoundLoop()
    },
    'board:round-timeout': (payload: { round: string }) => {
        if (payload.round) lobby.markRoundTimeout()
    },
    'board:player-card-selected': (payload: Parameters<typeof lobby.recordPlayerSelectedCard>[0]) => lobby.recordPlayerSelectedCard(payload),
    'board:player-card-unselected': (payload: { playerId: string; card?: WhiteCard | null }) => lobby.recordPlayerUnselectedCard(payload),
    'board:player-card-locked': (payload: { playerId: string }) => lobby.recordPlayerCardLocked(payload),
    'board:player-card-lock-boost': (payload: { playerId: string; selectionLockDurationMs?: number; selectionLockExpiresAt?: number }) => lobby.recordSelectionLockBoost(payload),
    'player:card-swapped': (payload: { playerId: string }) => lobby.recordCardSwapped(payload.playerId),
    'czar:cursor-update': (payload: { playerId?: string; x: number; y: number; visible?: boolean }) => lobby.recordCzarCursor(payload),
    'czar:selection-updated': (payload: { selection: Parameters<typeof lobby.setCzarSelection>[0] }) => lobby.setCzarSelection(payload.selection),
    'czar:rating-started': (payload: { durationMs?: number; expiresAt?: number }) => lobby.startCzarRating(payload),
    'czar:rating-voted': (payload: Parameters<typeof lobby.recordCzarRatingVote>[0]) => lobby.recordCzarRatingVote(payload),
    'czar:rating-result': (payload: Parameters<typeof lobby.resolveCzarRating>[0]) => lobby.resolveCzarRating(payload),
}

const bindSocket = (s: Socket) => Object.entries(serverHandlers).forEach(([event, fn]) => s.on(event, fn))
const unbindSocket = (s: Socket) => Object.entries(serverHandlers).forEach(([event, fn]) => s.off(event, fn))

let boundSocket: Socket | null = null

onMounted(async () => {
    if (socket) {
        bindSocket(socket)
        boundSocket = socket
    }
    await loadPlayers()
    if (disposed) return
    if (!boundSocket && socket) {
        bindSocket(socket)
        boundSocket = socket
    }
    if (!socket) return

    if (shouldSkipName.value && !hasJoined.value) {
        await joinWithName()
    }
})

onBeforeRouteLeave(async () => {
    if (kicked || leaveConfirmed || !hasJoined.value) return true
    leaveConfirmed = await lobby.confirmLeave()
    return leaveConfirmed
})

onBeforeUnmount(() => {
    disposed = true
    if (!kicked) lobby.leaveLobby(lobbyId)
    else lobby.resetLobby()
    if (boundSocket) unbindSocket(boundSocket)
    boundSocket = null
})

watch(() => connection.reconnectTick, async () => {
    if (disposed || !hasJoined.value) return
    const res = await lobby.resyncState(lobbyId)
    if (disposed || res.error !== 'not_found') return
    lobby.resetLobby()
    await loadPlayers()
})

type Ack = { ok?: boolean; error?: string }

const watchPending = <T>(tick: () => number, take: () => T | null | undefined, send: (value: T) => Promise<Ack>, clear: () => void) =>
    watch(tick, (value) => {
        if (!value) return
        const pending = take()
        if (!pending) return
        void lobby.resyncOnError(send(pending))
        clear()
    })

watchPending(
    () => lobby.pendingSelectedCardTick,
    () => (lobby.pendingSelectedCards?.length ? lobby.pendingSelectedCards : null),
    (cards) => connection.emitWithAck<Ack>('player:card-selected', { lobbyId, cards }),
    () => lobby.clearPendingSelectedCards(),
)

watchPending(
    () => lobby.pendingUnselectedCardTick,
    () => lobby.pendingUnselectedCard,
    () => connection.emitWithAck<Ack>('player:card-unselected', { lobbyId }),
    () => lobby.clearPendingUnselectedCard(),
)

watchPending(
    () => lobby.pendingSwapCardTick,
    () => lobby.pendingSwapCard,
    (card) => connection.emitWithAck<Ack>('player:card-swap', { lobbyId, card }),
    () => lobby.clearPendingSwapCard(),
)

watchPending(
    () => lobby.pendingCzarSelectedTick,
    () => lobby.pendingCzarSelectedEntry,
    (entry) => connection.emitWithAck<Ack>('czar:card-selected', { lobbyId, entry: { playerId: entry.playerId } }),
    () => lobby.clearPendingCzarSelectedEntry(),
)
</script>

<template>
    <GameShell>
        <JoinScreen v-if="!hasJoined && !isLoading && !shouldSkipName" v-model:name-input="nameInput" v-model:password-input="passwordInput" :password-required="passwordRequired" :error-message="errorMessage" @join="joinWithName" />

        <GameScreen v-else-if="hasJoined && !isLoading" />
    </GameShell>
</template>
