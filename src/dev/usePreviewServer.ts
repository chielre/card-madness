import { onBeforeUnmount, watch } from 'vue'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore } from '@/store/LobbyStore'
import { serverNow } from '@/utils/serverClock'
import { CZAR_RESULT_SECONDS, PREVIEW_LOBBY_ID, playerId, previewLobbyList, recordCzarVotes, showCzarPick, startRound, vote, whiteCard } from './previewData'
import type { PreviewContext, PreviewState } from './previewStates'

const LOCK_MS = 5000

// Answers the store instead of the real server, so that clicking in a preview never reaches a game.
export function usePreviewServer(getState: () => PreviewState | null, wait: PreviewContext['wait']) {
    const connection = useConnectionStore()
    const lobby = useLobbyStore()
    const original = {
        emit: connection.emit,
        emitWithAck: connection.emitWithAck,
        getSocketSafe: connection.getSocketSafe,
        dev: connection.dev,
    }
    let nextCard = 60
    let nextRound = 1

    const finishCzarVote = async (target: number) => {
        await wait(1)
        recordCzarVotes(Object.fromEntries(lobby.players.map((_, voter) => [voter, voter % 3 === 2 ? voter : target])), 'decided')
        await wait(CZAR_RESULT_SECONDS)
        if (lobby.phase === 'czar-selection') startRound(target)
    }

    const answer = async (event: string, payload: any): Promise<unknown> => {
        switch (event) {
            case 'room:list': {
                const list = getState()?.lobbyList
                if (list === 'loading') return new Promise(() => {})
                return { lobbies: list === 'empty' ? [] : previewLobbyList() }
            }
            case 'room:create':
                return { lobbyId: PREVIEW_LOBBY_ID, selectedPacks: [], settings: connection.rules?.settings.defaults }
            case 'room:state':
                return { error: 'preview' }
            case 'room:settings-update':
                return { ok: true, settings: payload.settings }
            case 'packs:update':
                lobby.setPacks(payload.packs)
                break
            case 'room:kick':
                lobby.removePlayer(payload.playerId)
                break
            case 'room:phase-set':
                lobby.setPhase(payload.phase)
                break
            case 'player:ready':
                lobby.updatePlayer(playerId(0), { ready: true })
                break
            case 'player:card-fill':
                if (getState()?.cardFillFails) return { error: 'timeout' }
                lobby.setCurrentPlayerCards((lobby.currentPlayer?.white_cards ?? []).map((own) =>
                    own.blank && own.card_id === payload.card.card_id ? { ...own, text: payload.text.trim() } : own))
                break
            case 'czar:selection-vote':
                lobby.czarSelection?.votedIds.push(playerId(0))
                if (getState()?.finishesCzarVote) void finishCzarVote(lobby.players.findIndex(({ id }) => id === payload.playerId))
                break
            case 'czar:rating-vote':
                vote(0, payload.vote)
                break
            case 'round:next':
                startRound(lobby.isCurrentPlayerCzar ? 1 : 0, nextRound++)
                break
        }
        return { ok: true }
    }

    connection.emit = async () => {}
    connection.emitWithAck = answer as typeof connection.emitWithAck
    connection.getSocketSafe = () => null
    connection.dev = { skipName: false, phaseButtons: false, spawnBots: false }

    onBeforeUnmount(() => {
        connection.emit = original.emit
        connection.emitWithAck = original.emitWithAck
        connection.getSocketSafe = original.getSocketSafe
        connection.dev = original.dev
    })

    // In the real game pages/Lobby.vue sends these to the server.
    watch(() => lobby.pendingSelectedCardTick, async () => {
        const cards = lobby.pendingSelectedCards
        if (!cards?.length) return
        lobby.clearPendingSelectedCards()
        const tick = lobby.pendingSelectedCardTick
        const id = playerId(0)
        lobby.recordPlayerSelectedCard({ playerId: id, cards, selectionLockDurationMs: LOCK_MS, selectionLockExpiresAt: serverNow() + LOCK_MS })
        await wait(LOCK_MS / 1000)
        if (tick === lobby.pendingSelectedCardTick) lobby.recordPlayerCardLocked({ playerId: id })
    })
    watch(() => lobby.pendingUnselectedCardTick, () => {
        if (!lobby.pendingUnselectedCard) return
        lobby.clearPendingUnselectedCard()
        lobby.recordPlayerUnselectedCard({ playerId: playerId(0) })
    })
    watch(() => lobby.pendingSwapCardTick, () => {
        const card = lobby.pendingSwapCard
        const player = lobby.currentPlayer
        if (!card || !player) return
        lobby.clearPendingSwapCard()
        lobby.setCurrentPlayerCards(player.white_cards.map((own) =>
            own.pack === card.pack && own.card_id === card.card_id ? whiteCard(nextCard++) : own))
        lobby.updatePlayer(player.id, { points: (player.points ?? 0) - (lobby.points?.cardSwapCost ?? 0) })
        lobby.recordCardSwapped(player.id)
    })
    watch(() => lobby.pendingCzarSelectedTick, () => {
        const entry = lobby.pendingCzarSelectedEntry
        if (!entry) return
        lobby.clearPendingCzarSelectedEntry()
        showCzarPick(entry.playerId)
    })
}
