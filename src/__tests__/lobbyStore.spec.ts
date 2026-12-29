import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'

const fakeSocket = {
    id: 'me',
    emit: vi.fn(),
    connected: true,
    ackResponse: undefined as unknown,
    timeout: vi.fn(() => ({
        emit: (event: string, payload: unknown, cb: (err: Error | null, res?: unknown) => void) => {
            fakeSocket.emit(event, payload)
            cb(fakeSocket.ackResponse === undefined ? new Error('timeout') : null, fakeSocket.ackResponse as any)
        },
    })),
}
const conn = reactive({
    playerId: 'me' as string | null,
    isConnected: true,
    getSocketSafe: () => fakeSocket,
    ensureSocket: vi.fn(async () => fakeSocket),
    emitWithAck: vi.fn(async (..._args: unknown[]): Promise<any> => ({})),
    emit: vi.fn(async (event: string, payload: unknown) => { fakeSocket.emit(event, payload) }),
})

vi.mock('@/store/ConnectionStore', () => ({ useConnectionStore: () => conn }))
vi.mock('@/router', () => ({ default: { push: vi.fn(), replace: vi.fn() } }))

import { useLobbyStore, DEFAULT_POINTS } from '@/store/LobbyStore'
const CARD_SWAP_COST = DEFAULT_POINTS.cardSwapCost
import { DEFAULT_LOBBY_SETTINGS } from '@/types/lobbySettings'
import { useUiStore } from '@/store/UiStore'
import router from '@/router'

const players = () => ([
    { id: 'me', name: 'Me', ready: true, points: 3, white_cards: [{ pack: 'cm_base', card_id: 1 }] },
    { id: 'p2', name: 'Two', ready: false, points: 0, white_cards: [] },
    { id: 'p3', name: 'Three', white_cards: [] },
])

const round = (czar = 'p2') => ({
    cardSelector: { player: czar, selectedCard: null },
    blackCard: { pack: 'cm_base', card_id: 0 },
    playerSelectedCards: [] as any[],
})

describe('LobbyStore', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        fakeSocket.emit.mockClear()
        fakeSocket.ackResponse = undefined
        conn.emitWithAck.mockReset()
        conn.emitWithAck.mockResolvedValue({})
        conn.playerId = 'me'
        fakeSocket.id = 'me'
    })

    it('applyServerState normalizes players and fills the store', () => {
        const lobby = useLobbyStore()
        lobby.applyServerState({
            lobbyId: '12345', host: 'me', phase: 'board', players: players() as any, selectedPacks: ['cm_base'] as any,
            settings: { roundCount: 3 }, config: { lockBoostCooldownMs: 500 },
            currentRound: round() as any, currentRoundNumber: 2, gameRound: 1,
            phaseTimerPhase: 'board', phaseTimerDurationMs: 1000, phaseTimerExpiresAt: 5,
            roundTimerDurationMs: 2000, roundTimerExpiresAt: 7,
        })
        expect(lobby.lobbyId).toBe('12345')
        expect(lobby.players[2]).toMatchObject({ ready: false, points: 0, pointsLost: 0, pointsLostThisRound: 0 })
        expect(lobby.settings).toEqual({ ...DEFAULT_LOBBY_SETTINGS, roundCount: 3 })
        expect(lobby.config.lockBoostCooldownMs).toBe(500)
        expect(lobby.currentRoundNumber).toBe(2)
        expect(lobby.currentGameRound).toBe(1)
        expect([lobby.phaseTimerPhase, lobby.phaseTimerDurationMs, lobby.phaseTimerExpiresAt]).toEqual(['board', 1000, 5])
        expect([lobby.roundTimerDurationMs, lobby.roundTimerExpiresAt]).toEqual([2000, 7])
        expect(lobby.roundStartedTick).toBe(1)
        lobby.applyServerState({ lobbyId: '12345', host: 'me', phase: 'board', players: [], selectedPacks: [] } as any)
        expect(lobby.roundStartedTick).toBe(1)
    })

    it('derives current-player flags', () => {
        const lobby = useLobbyStore()
        lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'board', players: players() as any, selectedPacks: [], currentRound: round() as any, currentRoundNumber: 1 })
        expect(lobby.currentPlayer?.name).toBe('Me')
        expect(lobby.currentPlayerId).toBe('me')
        expect(lobby.isHost).toBe(true)
        expect(lobby.isCurrentPlayerCzar).toBe(false)
        expect(lobby.currentCzar?.id).toBe('p2')
        expect(lobby.isPlayerCzar('p2')).toBe(true)
        expect(lobby.canPlayCard).toBe(true)
        expect(lobby.isCardSwapEnabled).toBe(true)
        expect(lobby.canSwapCard).toBe(true)
        expect(lobby.canCurrentPlayerKickPlayer('p2')).toBe(true)
        expect(lobby.canCurrentPlayerKickPlayer('me')).toBe(false)
        expect(lobby.isWaitingForRound).toBe(false)

        lobby.updatePlayer('me', { points: CARD_SWAP_COST - 1 })
        expect(lobby.canSwapCard).toBe(false)
        lobby.updatePlayer('me', { points: CARD_SWAP_COST })
        lobby.setLobbySettings({ cardSwapEnabled: false })
        expect(lobby.canSwapCard).toBe(false)

        lobby.players[0].eligibleFromRound = 2
        expect(lobby.isWaitingForRound).toBe(true)
        expect(lobby.canPlayCard).toBe(false)

        lobby.setCurrentRound(round('me') as any)
        expect(lobby.isCurrentPlayerCzar).toBe(true)
    })

    it('resolves the own hand', () => {
        const lobby = useLobbyStore()
        lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'board', players: players() as any, selectedPacks: [] })
        const hand = lobby.currentPlayerWhiteCards
        expect(hand).toHaveLength(1)
        expect(hand[0]).toMatchObject({ pack: 'cm_base', card_id: 1 })
        expect(typeof hand[0].text).toBe('string')
        expect(lobby.getCurrentPlayerWhiteCard('cm_base', '1')?.card_id).toBe(1)
        expect(lobby.getCurrentPlayerWhiteCard('cm_base', 2)).toBeNull()
        lobby.setCurrentPlayerCards([{ pack: 'cm_base', card_id: 2 }])
        expect(lobby.currentPlayerWhiteCards.map((c) => c.card_id)).toEqual([2])
    })

    it('player list operations', () => {
        const lobby = useLobbyStore()
        lobby.setPlayers(players() as any)
        lobby.addPlayer({ id: 'p2', name: 'dup', white_cards: [] })
        expect(lobby.players).toHaveLength(3)
        lobby.addPlayer({ id: 'p4', name: 'Four', white_cards: [] })
        expect(lobby.players[3]).toMatchObject({ id: 'p4', ready: false, points: 0 })
        lobby.removePlayer('p4')
        expect(lobby.playerExists('p4')).toBe(false)
        lobby.updatePlayer('p2', { ready: true })
        expect(lobby.getPlayer('p2')?.ready).toBe(true)
    })

    it('setPhase("lobby") resets the runtime state', () => {
        const lobby = useLobbyStore()
        lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'board', players: players() as any, selectedPacks: ['cm_base'] as any, currentRound: round() as any, currentRoundNumber: 3, gameRound: 2, settings: { selectionLockTimeMs: 5000 } })
        lobby.queueSelectedCards([{ pack: 'cm_base', card_id: 1 }])
        lobby.recordCzarCursor({ x: 1, y: 2 })
        lobby.startCzarRating({ durationMs: 10, expiresAt: 20 })
        lobby.setPhaseTimer('board', 1, 2)
        lobby.setPhase('lobby')
        expect(lobby.phase).toBe('lobby')
        expect(lobby.players.every((p) => p.points === 0 && p.ready === false && p.white_cards.length === 0 && p.eligibleFromRound === 1)).toBe(true)
        expect(lobby.selectedPacks).toEqual([])
        expect(lobby.currentRound).toBeNull()
        expect(lobby.currentRoundNumber).toBe(0)
        expect(lobby.currentGameRound).toBe(0)
        expect(lobby.roundStartedTick).toBe(0)
        expect(lobby.pendingSelectedCards).toBeNull()
        expect(lobby.pendingSelectedCardTick).toBe(0)
        expect(lobby.czarCursor).toBeNull()
        expect(lobby.czarRating.active).toBe(false)
        expect(lobby.selectionLockDurationMs).toBe(5000)
        expect(lobby.phaseTimerPhase).toBe('')
        expect(lobby.czarRatingStartedTick).toBe(1)
        lobby.selectedPacks = ['x']
        lobby.setPhase('lobby')
        expect(lobby.selectedPacks).toEqual(['x'])
    })

    it('pending queues bump ticks', () => {
        const lobby = useLobbyStore()
        const card = { pack: 'cm_base', card_id: 1 }
        lobby.queueSelectedCards([card])
        lobby.queueUnselectedCard(card)
        lobby.queueSwapCard(card)
        lobby.queueCzarSelectedEntry({ playerId: 'p2' })
        expect([lobby.pendingSelectedCardTick, lobby.pendingUnselectedCardTick, lobby.pendingSwapCardTick, lobby.pendingCzarSelectedTick]).toEqual([1, 1, 1, 1])
        lobby.clearPendingSelectedCards()
        lobby.clearPendingUnselectedCard()
        lobby.clearPendingSwapCard()
        lobby.clearPendingCzarSelectedEntry()
        expect([lobby.pendingSelectedCards, lobby.pendingUnselectedCard, lobby.pendingSwapCard, lobby.pendingCzarSelectedEntry]).toEqual([null, null, null, null])
        lobby.recordCardSwapped('p2')
        lobby.recordCardSwapped('')
        expect([lobby.cardSwappedTick, lobby.lastSwappedPlayerId]).toEqual([1, 'p2'])
    })

    it('record selected / unselected / locked upserts round entries', () => {
        const lobby = useLobbyStore()
        lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'board', players: players() as any, selectedPacks: [], currentRound: round() as any })
        const card = { pack: 'cm_base', card_id: 1 }
        lobby.recordPlayerSelectedCard({ playerId: 'p3', cards: [card], selectionLockDurationMs: 100, selectionLockExpiresAt: 200, sync: true })
        expect(lobby.currentRound?.playerSelectedCards).toEqual([{ playerId: 'p3', cards: [card], locked: false }])
        expect(lobby.lastSelectedCard).toEqual({ playerId: 'p3', card, action: 'selected', sync: true })
        expect([lobby.selectionLockDurationMs, lobby.selectionLockExpiresAt, lobby.selectedCardAnimTick]).toEqual([100, 200, 1])

        lobby.recordPlayerCardLocked({ playerId: 'p3' })
        lobby.recordPlayerCardLocked({ playerId: 'nobody' })
        expect(lobby.currentRound?.playerSelectedCards).toEqual([{ playerId: 'p3', cards: [card], locked: true }])

        lobby.recordPlayerSelectedCard({ playerId: 'p3' })
        expect(lobby.currentRound?.playerSelectedCards).toEqual([{ playerId: 'p3', cards: [card], locked: true }])
        expect(lobby.lastSelectedCard).toEqual({ playerId: 'p3', card: null, action: 'selected', sync: undefined })

        lobby.recordPlayerUnselectedCard({ playerId: 'p3', card })
        expect(lobby.currentRound?.playerSelectedCards).toEqual([])
        expect(lobby.lastSelectedCard).toEqual({ playerId: 'p3', card, action: 'unselected' })
        expect(lobby.selectedCardAnimTick).toBe(3)
    })

    it('selected entries for the board hide own entry and resolve only in czar', () => {
        const lobby = useLobbyStore()
        const r = round()
        r.playerSelectedCards = [
            { playerId: 'me', cards: [{ pack: 'cm_base', card_id: 1 }] },
            { playerId: 'p3', cards: [{ pack: 'cm_base', card_id: 2 }], locked: true },
        ]
        lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'board', players: players() as any, selectedPacks: [], currentRound: r as any })
        expect(lobby.selectedEntriesForBoard).toEqual([{ ...r.playerSelectedCards[1], resolved: null }])
        expect(lobby.getSelectedEntryForPlayerId('me')).toBeNull()
        expect(lobby.getSelectedEntryForPlayerId(null)).toBeNull()
        lobby.phase = 'czar'
        const entries = lobby.selectedEntriesForBoard
        expect(entries).toHaveLength(2)
        expect(typeof entries[0].resolved?.[0]?.text).toBe('string')
        lobby.currentRound!.playerSelectedCards[0].cards = null
        expect(lobby.selectedEntriesForBoard.every((e) => e.resolved === null)).toBe(true)
    })

    it('black card helpers', () => {
        const lobby = useLobbyStore()
        expect(lobby.blackCardAnswerCount).toBe(1)
        expect(lobby.blackCardHtml).toBeNull()
        lobby.setCurrentRound(round() as any)
        expect(lobby.blackCardHtml).toContain('card-answer')
        lobby.currentRound!.blackCard = { pack: 'nope', card_id: 0 }
        expect(lobby.blackCardHtml).toBeNull()
        expect(lobby.blackCardAnswerCount).toBe(1)
    })

    it('czar rating lifecycle', () => {
        const lobby = useLobbyStore()
        lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'czar-result', players: players() as any, selectedPacks: [], currentRound: round() as any })
        expect(lobby.canRate).toBe(false)
        lobby.recordCzarRatingVote({ playerId: 'p3', vote: 'up' })
        expect(lobby.czarRatingVotedTick).toBe(0)

        lobby.startCzarRating({ durationMs: 1000, expiresAt: 99 })
        expect(lobby.czarRating).toMatchObject({ active: true, durationMs: 1000, expiresAt: 99, up: 0, down: 0, myVote: null })
        expect(lobby.canRate).toBe(true)
        expect(lobby.hasRated).toBe(false)

        lobby.recordCzarRatingVote({ playerId: 'p3', vote: 'down', up: 0, down: 1 })
        expect(lobby.czarRating.down).toBe(1)
        expect(lobby.czarRating.myVote).toBeNull()
        expect(lobby.lastCzarRatingVote).toEqual({ playerId: 'p3', vote: 'down' })

        lobby.submitCzarRatingVote('up')
        expect(lobby.czarRating.myVote).toBe('up')
        expect(conn.emitWithAck).toHaveBeenCalledWith('czar:rating-vote', { lobbyId: '1', vote: 'up' })
        expect(lobby.hasRated).toBe(true)
        lobby.submitCzarRatingVote('down')
        expect(conn.emitWithAck).toHaveBeenCalledTimes(1)

        lobby.recordCzarRatingVote({ playerId: 'me', vote: 'up', up: 1, down: 1 })
        expect(lobby.czarRating.myVote).toBe('up')

        lobby.resolveCzarRating({ result: 'tie', up: 1, down: 1, bonus: 0 })
        expect(lobby.czarRating).toMatchObject({ active: false, resolved: true, result: 'tie', bonus: 0 })
        expect(lobby.czarRatingResolvedTick).toBe(1)
        expect(lobby.canRate).toBe(false)

        lobby.resetCzarRating()
        expect(lobby.czarRating.resolved).toBe(false)
        expect(lobby.lastCzarRatingVote).toBeNull()
    })

    it('czar cannot rate', () => {
        const lobby = useLobbyStore()
        lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'czar-result', players: players() as any, selectedPacks: [], currentRound: round('me') as any })
        lobby.startCzarRating({ durationMs: 1000, expiresAt: 99 })
        expect(lobby.canRate).toBe(false)
    })

    it('requestLockBoost is throttled per player', () => {
        vi.useFakeTimers()
        try {
            vi.setSystemTime(10_000)
            const lobby = useLobbyStore()
            lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'board', players: players() as any, selectedPacks: [], currentRound: round() as any, config: { lockBoostCooldownMs: 100 } })
            lobby.requestLockBoost('me')
            lobby.requestLockBoost('me')
            lobby.requestLockBoost('p3')
            expect(fakeSocket.emit).toHaveBeenCalledTimes(2)
            vi.setSystemTime(10_100)
            lobby.requestLockBoost('me')
            expect(fakeSocket.emit).toHaveBeenCalledTimes(3)
            expect(fakeSocket.emit).toHaveBeenLastCalledWith('player:card-lock-boost', { lobbyId: '1', playerId: 'me' })
            lobby.phase = 'czar'
            vi.setSystemTime(20_000)
            lobby.requestLockBoost('me')
            expect(fakeSocket.emit).toHaveBeenCalledTimes(3)
        } finally {
            vi.useRealTimers()
        }
    })

    it('emits: create/join/state/settings/ready', async () => {
        const lobby = useLobbyStore()
        conn.emitWithAck.mockResolvedValueOnce({ lobbyId: '55555', selectedPacks: ['cm_base'], settings: { roundCount: 4 } })
        await lobby.createLobby('Me', 'nl', { roundCount: 4 })
        expect(conn.emitWithAck).toHaveBeenLastCalledWith('room:create', { hostName: 'Me', language: 'nl', settings: { roundCount: 4 } })
        expect([lobby.lobbyId, lobby.selectedPacks, lobby.settings.roundCount]).toEqual(['55555', ['cm_base'], 4])

        conn.emitWithAck.mockResolvedValueOnce({ error: 'not_found' })
        expect(await lobby.joinLobby('1', 'x')).toEqual({ error: 'not_found' })
        expect(lobby.lobbyId).toBe('55555')

        conn.emitWithAck.mockResolvedValueOnce({ lobbyId: '55555', host: 'p2', phase: 'lobby', players: players(), selectedPacks: [] })
        await lobby.joinLobby('55555', 'Me', 'nl')
        expect(conn.emitWithAck).toHaveBeenLastCalledWith('room:join', { lobbyId: '55555', name: 'Me', language: 'nl' })
        expect(lobby.host).toBe('p2')

        conn.emitWithAck.mockResolvedValueOnce({ ok: true })
        await lobby.setReady('55555', false)
        expect(conn.emitWithAck).toHaveBeenLastCalledWith('player:ready', { lobbyId: '55555', ready: false })
        expect(lobby.getPlayer('me')?.ready).toBe(false)

        expect(await lobby.updateLobbySettings('', {})).toEqual({ error: 'invalid_payload' })
        conn.emitWithAck.mockResolvedValueOnce({ ok: true, settings: { roundCount: 5 } })
        await lobby.updateLobbySettings('55555', { roundCount: 5 })
        expect(lobby.settings.roundCount).toBe(5)

        await lobby.setSelectedPacks('55555', ['cm_nsfw'])
        expect(lobby.selectedPacks).toEqual(['cm_nsfw'])
    })

    it('a refused action resyncs with the server state', async () => {
        const lobby = useLobbyStore()
        const state = (entries: any[], extra = {}) => ({
            lobbyId: '7', host: 'me', phase: 'board', players: players(), currentRound: { ...round(), playerSelectedCards: entries },
            currentRoundNumber: 1, ...extra,
        })
        lobby.applyServerState(state([]) as any)

        conn.emitWithAck.mockResolvedValueOnce(state([]))
        await lobby.resyncOnError(Promise.resolve({ error: 'rate_limited' }))
        expect(conn.emitWithAck).toHaveBeenLastCalledWith('room:state', { lobbyId: '7' })
        expect([lobby.ownSelectionConfirmedTick, lobby.ownSelectionMissingTick]).toEqual([0, 1])

        conn.emitWithAck.mockResolvedValueOnce(state([{ playerId: 'me', cards: [], locked: true }], { currentRoundNumber: 2 }))
        const started = lobby.roundStartedTick
        await lobby.resyncOnError(Promise.reject(new Error('timeout')))
        expect([lobby.ownSelectionConfirmedTick, lobby.roundStartedTick]).toEqual([1, started + 1])

        conn.emitWithAck.mockClear()
        await lobby.resyncOnError(Promise.resolve({ ok: true }))
        expect(conn.emitWithAck).not.toHaveBeenCalled()

        await lobby.requestNextRound()
        await lobby.returnToLobby()
        expect(conn.emitWithAck.mock.calls.map((c) => c[0])).toEqual(['round:next', 'room:phase-set'])
    })

    it('a refused rating vote can be cast again', async () => {
        const lobby = useLobbyStore()
        lobby.applyServerState({ lobbyId: '1', host: 'p2', phase: 'czar-result', players: players() as any, selectedPacks: [], currentRound: round() })
        lobby.startCzarRating({ durationMs: 1000, expiresAt: 5 })
        conn.emitWithAck.mockResolvedValueOnce({ error: 'rate_limited' })
        lobby.submitCzarRatingVote('up')
        await vi.waitFor(() => expect(lobby.czarRating.myVote).toBeNull())
    })

    it('fire-and-forget emits', async () => {
        const lobby = useLobbyStore()
        lobby.lobbyId = '7'
        await lobby.spawnBot()
        lobby.sendCzarCursor({ x: 0.5, y: 0.25 }, false)
        await lobby.setPlayerLanguage('7', 'en')
        const events = fakeSocket.emit.mock.calls.map((c) => c[0])
        expect(events).toEqual(['dev:spawn-bot', 'czar:cursor-update', 'player:language'])
        expect(fakeSocket.emit.mock.calls[1][1]).toEqual({ lobbyId: '7', x: 0.5, y: 0.25, visible: false })
    })

    it('keeps the own hand when the server leaves white_cards out (K3)', () => {
        const lobby = useLobbyStore()
        lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'board', players: players() as any, selectedPacks: [] })
        lobby.setPlayers([{ id: 'me', name: 'Me', points: 4 }, { id: 'p2', name: 'Two', handSize: 5 }])
        expect(lobby.currentPlayer?.white_cards).toEqual([{ pack: 'cm_base', card_id: 1 }])
        expect(lobby.currentPlayer?.points).toBe(4)
        expect(lobby.getPlayer('p2')?.white_cards).toEqual([])
        lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'board', players: [{ id: 'me', name: 'Me' }] as any, selectedPacks: [], myCards: [{ pack: 'cm_base', card_id: 2 }] })
        expect(lobby.currentPlayer?.white_cards).toEqual([{ pack: 'cm_base', card_id: 2 }])
        lobby.addPlayer({ id: 'p9', name: 'Nine' })
        expect(lobby.getPlayer('p9')?.white_cards).toEqual([])
    })

    it('reads point values from config.points (K6)', () => {
        const lobby = useLobbyStore()
        expect(lobby.points).toEqual(DEFAULT_POINTS)
        lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'lobby', players: [], selectedPacks: [], config: { points: { cardSwapCost: 3 } } })
        expect(lobby.points).toEqual({ ...DEFAULT_POINTS, cardSwapCost: 3 })
    })

    it('keeps cardCount for face-down entries (S3)', () => {
        const lobby = useLobbyStore()
        lobby.applyServerState({ lobbyId: '1', host: 'me', phase: 'board', players: players() as any, selectedPacks: [], currentRound: round() as any })
        lobby.recordPlayerSelectedCard({ playerId: 'p3', cardCount: 2 })
        expect(lobby.currentRound?.playerSelectedCards).toEqual([{ playerId: 'p3', cards: null, locked: false, cardCount: 2 }])
        lobby.recordPlayerCardLocked({ playerId: 'p3' })
        expect(lobby.currentRound?.playerSelectedCards[0]).toMatchObject({ locked: true, cardCount: 2 })
    })

    it('checkLobbyExists uses room:exists and falls back to room:state, never applying state (K5)', async () => {
        const lobby = useLobbyStore()
        conn.emitWithAck.mockResolvedValueOnce({ ok: true, phase: 'lobby' })
        expect(await lobby.checkLobbyExists('12345')).toBe(true)
        expect(conn.emitWithAck).toHaveBeenLastCalledWith('room:exists', { lobbyId: '12345' }, 2000)
        conn.emitWithAck.mockRejectedValueOnce(new Error('timeout'))
        conn.emitWithAck.mockResolvedValueOnce({ lobbyId: '12345', host: 'x', phase: 'board', players: players(), selectedPacks: [] })
        expect(await lobby.checkLobbyExists('12345')).toBe(true)
        expect(conn.emitWithAck).toHaveBeenLastCalledWith('room:state', { lobbyId: '12345' })
        expect(lobby.players).toEqual([])
        conn.emitWithAck.mockResolvedValueOnce({ error: 'not_found' })
        expect(await lobby.checkLobbyExists('99999')).toBe(false)
        expect(await lobby.checkLobbyExists('')).toBe(false)
    })

    it('lobby list, lobby info and passwords', async () => {
        const lobby = useLobbyStore()
        const entry = { lobbyId: '12345', visibility: 'public', phase: 'lobby', started: false, joinable: true, playerCount: 1, maxPlayers: 10, packs: [], language: 'nl' }
        conn.emitWithAck.mockResolvedValueOnce({ lobbies: [entry] })
        expect(await lobby.fetchLobbyList()).toEqual([entry])
        expect(conn.emitWithAck).toHaveBeenLastCalledWith('room:list', {})

        conn.emitWithAck.mockResolvedValueOnce({ ok: true, passwordRequired: true })
        expect((await lobby.fetchLobbyInfo('12345'))?.passwordRequired).toBe(true)
        conn.emitWithAck.mockResolvedValueOnce({ error: 'not_found' })
        expect(await lobby.fetchLobbyInfo('12345')).toBeNull()

        conn.emitWithAck.mockResolvedValueOnce({ error: 'wrong_password' })
        await lobby.joinLobby('12345', 'Me', 'nl', 'pw')
        expect(conn.emitWithAck).toHaveBeenLastCalledWith('room:join', { lobbyId: '12345', name: 'Me', language: 'nl', password: 'pw' })

        conn.emitWithAck.mockResolvedValueOnce({ ok: true, settings: { visibility: 'password' } })
        await lobby.updateLobbySettings('12345', { visibility: 'password' }, 'pw')
        expect(conn.emitWithAck).toHaveBeenLastCalledWith('room:settings-update', { lobbyId: '12345', settings: { visibility: 'password' }, password: 'pw' })
        expect(lobby.settings.visibility).toBe('password')

        lobby.rememberJoinPassword('12345', 'secret')
        expect(lobby.takeJoinPassword('12345')).toBe('secret')
        expect(lobby.takeJoinPassword('12345')).toBe('')
    })

    it('setSelectedPacks reverts when the server rejects it (K8)', async () => {
        const lobby = useLobbyStore()
        lobby.selectedPacks = ['a']
        fakeSocket.ackResponse = { error: 'not_host' }
        await lobby.setSelectedPacks('1', ['a', 'b'])
        expect(lobby.selectedPacks).toEqual(['a'])
        fakeSocket.ackResponse = { ok: true }
        await lobby.setSelectedPacks('1', ['c'])
        expect(lobby.selectedPacks).toEqual(['c'])
        fakeSocket.ackResponse = undefined
        await lobby.setSelectedPacks('1', ['d'])
        expect(lobby.selectedPacks).toEqual(['d'])
    })

    it('blackCardTemplateHtml has empty answers; blackCardHtml fills the pick', () => {
        const lobby = useLobbyStore()
        expect(lobby.blackCardTemplateHtml).toBe('...')
        lobby.setCurrentRound(round() as any)
        expect(lobby.blackCardTemplateHtml).toContain('______')
        lobby.currentRound!.cardSelector.selectedCard = { playerId: 'p3', cards: [{ pack: 'cm_base', card_id: 1 }] }
        expect(lobby.blackCardHtml).not.toContain('______')
        expect(lobby.blackCardTemplateHtml).toContain('______')
    })

    it('leaveLobby resets the store and emits room:leave', async () => {
        const lobby = useLobbyStore()
        lobby.applyServerState({ lobbyId: '12345', host: 'me', phase: 'starting', players: players() as any, selectedPacks: ['cm_base'] as any, settings: { roundCount: 3 } })
        const res = await lobby.leaveLobby('12345')
        expect(conn.emitWithAck).toHaveBeenCalledWith('room:leave', { lobbyId: '12345' })
        expect(res).toEqual({})
        expect([lobby.lobbyId, lobby.phase, lobby.host]).toEqual(['', 'lobby', ''])
        expect(lobby.players).toEqual([])
        expect(lobby.selectedPacks).toEqual([])
        expect(lobby.settings).toEqual(DEFAULT_LOBBY_SETTINGS)
    })

    it('leaveLobby resolves with an error when the ack times out', async () => {
        conn.emitWithAck.mockRejectedValueOnce(new Error('timeout'))
        await expect(useLobbyStore().leaveLobby('12345')).resolves.toEqual({ error: 'timeout' })
    })

    it('confirmLeave asks through the confirm dialog', async () => {
        const ui = useUiStore()
        const pending = useLobbyStore().confirmLeave()
        expect(ui.isConfirmOpen).toBe(true)
        expect(ui.confirmIsDestructive).toBe(true)
        ui.resolveConfirm(true)
        await expect(pending).resolves.toBe(true)
    })

    it('confirmLeaveLobby navigates home and reports an aborted navigation', async () => {
        const replace = vi.mocked(router.replace)
        replace.mockResolvedValueOnce(undefined)
        await expect(useLobbyStore().confirmLeaveLobby()).resolves.toBe(true)
        expect(replace).toHaveBeenCalledWith({ name: 'main' })
        replace.mockResolvedValueOnce({ type: 4 } as any)
        await expect(useLobbyStore().confirmLeaveLobby()).resolves.toBe(false)
    })
})
