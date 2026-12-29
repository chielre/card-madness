import { defineStore } from 'pinia'
import { useConnectionStore } from './ConnectionStore'
import { resolveBlackCard, resolveWhiteCards, tryResolveWhiteCards, getBlackCardAnswerCount } from "@/utils/cards"
import type { CzarQuestionRef, ResolvedCard } from "@/utils/cards"
import router from '@/router'
import { i18n } from '@/i18n'
import { useUiStore } from './UiStore'
import type { LobbySettings, LobbySettingsInput } from '@/types/lobbySettings'

export type WhiteCard = {
    pack: string,
    card_id: number,
    name?: string,
    names?: string[],
    blank?: boolean,
    text?: string,
}

export type Player = {
    id: string
    name: string,
    language?: string,
    white_cards: WhiteCard[],
    handSize?: number
    ready?: boolean
    eligibleFromRound?: number
    points?: number
    pointsLost?: number
    pointsLostThisRound?: number
    isBot?: boolean
}

export type PlayerInput = Partial<Player> & { id: string; name: string }

export type SelectedCardEntry = {
    playerId: string
    cards?: WhiteCard[] | null
    cardCount?: number
    locked?: boolean
    resolved?: Partial<ResolvedCard>[] | null
}

export type RoundState = {
    cardSelector: {
        player: string | null
        selectedCard: { playerId: string; cards?: WhiteCard[] | null } | null
        autoPicked?: boolean
    }
    blackCard: { pack: string; card_id: number; names?: string[] } | null
    playerSelectedCards: SelectedCardEntry[]
    czarPickOpensAt?: number
    scores?: RoundScore[]
}

export type RoundScore = { playerId: string; from: number; to: number }

export type PointsConfig = {
    czarPicked: number
    czarSelect: number
    cardSwapCost: number
    czarRatingBonus: number
}

export type CzarSelection = {
    question: CzarQuestionRef
    attempt: number
    maxAttempts: number
    status: 'voting' | 'tie' | 'decided'
    lotteryStartsAt?: number
    votingOpensAt?: number
    votedIds: string[]
    votes?: Record<string, string>
    myVote?: string | null
    ranking: { playerId: string; votes: number }[]
}

export type CzarRatingVote = 'up' | 'down'

export type CzarRatingState = {
    active: boolean
    durationMs: number
    expiresAt: number
    votes: Record<string, CzarRatingVote>
    up: number
    down: number
    resolved: boolean
    result: 'win' | 'lose' | 'tie' | null
    bonus: number
    myVote: CzarRatingVote | null
}

const emptyCzarRating = (): CzarRatingState => ({
    active: false,
    durationMs: 0,
    expiresAt: 0,
    votes: {},
    up: 0,
    down: 0,
    resolved: false,
    result: null,
    bonus: 0,
    myVote: null,
})

type Game = {
    lobbyId: string,
    host: string,
    players: PlayerInput[],
    phase: string,
    selectedPacks: string[],
    settings?: LobbySettingsInput,
    config?: {
        lockBoostCooldownMs?: number,
        points?: PointsConfig,
    },
    currentRound?: RoundState | null,
    currentRoundNumber?: number,
    gameRound?: number,
    czarSelection?: CzarSelection | null,
    phaseTimerPhase?: string,
    phaseTimerDurationMs?: number,
    phaseTimerExpiresAt?: number,
    roundTimerDurationMs?: number,
    roundTimerExpiresAt?: number,
    myCards?: WhiteCard[],
    hand?: WhiteCard[],
    error?: string
}

type Ack = { ok?: boolean; error?: string }

export type LobbyInfo = {
    ok?: boolean
    error?: string
    phase?: string
    joinable?: boolean
    playerCount?: number
    maxPlayers?: number
    passwordRequired?: boolean
}

export type LobbyListEntry = {
    lobbyId: string
    visibility: 'public' | 'password'
    phase: string
    started: boolean
    joinable: boolean
    full: boolean
    playerCount: number
    maxPlayers: number
    packs: string[]
    language: string
}

const joinPasswords = new Map<string, string>()

const normalizePlayer = (player: PlayerInput): Player => ({
    ...player,
    white_cards: player.white_cards ?? [],
    ready: !!player.ready,
    points: Number(player.points) || 0,
    pointsLost: Number(player.pointsLost) || 0,
    pointsLostThisRound: Number(player.pointsLostThisRound) || 0,
})

const initialRuntimeState = () => ({
    phaseTimeoutTick: 0,
    phaseTimerPhase: '',
    phaseTimerDurationMs: 0,
    phaseTimerExpiresAt: 0,
    currentRound: null as RoundState | null,
    currentRoundNumber: 0,
    currentGameRound: 0,
    roundStartedTick: 0,
    roundTimerDurationMs: 0,
    roundTimerExpiresAt: 0,
    roundTimeoutTick: 0,
    pendingSelectedCards: null as WhiteCard[] | null,
    pendingSelectedCardTick: 0,
    pendingUnselectedCard: null as WhiteCard | null,
    pendingUnselectedCardTick: 0,
    ownSelectionConfirmedTick: 0,
    ownSelectionMissingTick: 0,
    pendingSwapCard: null as WhiteCard | null,
    pendingSwapCardTick: 0,
    pendingCzarSelectedEntry: null as { playerId: string; cards?: WhiteCard[] | null } | null,
    pendingCzarSelectedTick: 0,
    lastSelectedCard: null as { playerId: string; card?: WhiteCard | null; action: 'selected' | 'unselected'; sync?: boolean } | null,
    selectedCardAnimTick: 0,
    selectionLockDurationMs: 0,
    selectionLockExpiresAt: 0,
    lastSelectionLockBoost: null as { playerId: string; selectionLockDurationMs?: number; selectionLockExpiresAt?: number } | null,
    selectionLockBoostTick: 0,
    czarCursor: null as { playerId?: string; x: number; y: number; visible?: boolean } | null,
    czarCursorTick: 0,
    czarSelection: null as CzarSelection | null,
    czarRating: emptyCzarRating() as CzarRatingState,
    lastCzarRatingVote: null as { playerId: string; vote: CzarRatingVote } | null,
})

const lockBoostLastAt = new Map<string, number>()
let packsUpdateSeq = 0
let requestedPacks: string[] | null = null

const safeResolveBlackCard = (round: RoundState | null, answers?: string[]) => {
    const blackCard = round?.blackCard
    if (!blackCard) return null
    try {
        return resolveBlackCard(blackCard, answers).text
    } catch {
        return null
    }
}

export const useLobbyStore = defineStore('lobby', {
    state: () => ({
        lobbyId: '',
        players: [] as Player[],
        selectedPacks: [] as string[],
        settings: {} as LobbySettings,
        host: '' as string,
        phase: 'lobby' as string,
        lastSwappedPlayerId: null as string | null,
        cardSwappedTick: 0,
        czarRatingStartedTick: 0,
        czarRatingVotedTick: 0,
        czarRatingResolvedTick: 0,
        config: {
            lockBoostCooldownMs: 0,
        },
        points: null as PointsConfig | null,
        ...initialRuntimeState(),
    }),

    getters: {
        currentPlayerId(): string | null {
            return useConnectionStore().playerId ?? null
        },
        currentPlayer(): Player | null {
            const id = this.currentPlayerId
            if (!id) return null
            return this.players.find((p) => p.id === id) ?? null
        },
        isHost(): boolean {
            return !!this.currentPlayerId && this.currentPlayerId === this.host
        },
        currentCzar(): Player | null {
            const id = this.currentRound?.cardSelector?.player
            if (!id) return null
            return this.players.find((p) => p.id === id) ?? null
        },
        isCurrentPlayerCzar(): boolean {
            const id = this.currentPlayerId
            return !!id && id === this.currentRound?.cardSelector?.player
        },
        isWaitingForRound(): boolean {
            const p = this.currentPlayer
            if (!p || !this.currentRoundNumber) return false
            if (!['board', 'czar'].includes(this.phase)) return false
            const eligibleFromRound = Number(p.eligibleFromRound) || 1
            return eligibleFromRound > this.currentRoundNumber
        },
        canPlayCard(): boolean {
            return this.phase === 'board' && !this.isCurrentPlayerCzar && !this.isWaitingForRound
        },
        ownSelection(): SelectedCardEntry | null {
            return this.currentRound?.playerSelectedCards?.find((e) => e.playerId === this.currentPlayerId) ?? null
        },
        lockedPlayerIds(): string[] {
            return (this.currentRound?.playerSelectedCards ?? []).filter((e) => e.locked).map((e) => e.playerId)
        },
        isCardSwapEnabled(): boolean {
            return !!this.settings.cardSwapEnabled
        },
        canSwapCard(): boolean {
            if (!this.isCardSwapEnabled) return false
            if (!this.canPlayCard || !this.points) return false
            return (Number(this.currentPlayer?.points) || 0) >= this.points.cardSwapCost
        },
        canRate(): boolean {
            if (this.phase !== 'czar-result') return false
            if (!this.czarRating.active || this.czarRating.resolved) return false
            if (this.isCurrentPlayerCzar) return false
            return !!this.currentPlayerId
        },
        hasRated(): boolean {
            const id = this.currentPlayerId
            if (!id) return false
            return this.czarRating.myVote !== null || !!this.czarRating.votes[id]
        },
        currentPlayerWhiteCards(): ResolvedCard[] {
            return tryResolveWhiteCards(this.currentPlayer?.white_cards ?? [])
        },
        currentPlayerWhiteCardMap(): Map<string, ResolvedCard> {
            return new Map(this.currentPlayerWhiteCards.map((c) => [`${c.pack}:${c.card_id}`, c]))
        },
        blackCardAnswerCount(): number {
            const blackCard = this.currentRound?.blackCard
            if (!blackCard) return 1
            try {
                return Math.max(1, getBlackCardAnswerCount(blackCard))
            } catch {
                return 1
            }
        },
        blackCardHtml(): string | null {
            const round = this.currentRound
            if (!round?.blackCard) return null
            const selectedCards = round.cardSelector?.selectedCard?.cards ?? []
            try {
                const answers = selectedCards.length ? resolveWhiteCards(selectedCards).map((c) => c.text) : undefined
                return safeResolveBlackCard(round, answers)
            } catch {
                return null
            }
        },
        blackCardTemplateHtml(): string {
            return safeResolveBlackCard(this.currentRound) ?? (this.blackCardHtml || '...')
        },
        selectedEntriesForBoard(): SelectedCardEntry[] {
            const all = this.currentRound?.playerSelectedCards ?? []
            const ownId = this.currentPlayer?.id
            const entries = this.phase === 'czar' ? all : all.filter((entry) => entry.playerId !== ownId)

            if (!entries.length) return []
            if (this.phase !== 'czar' || entries.some((entry) => !entry.cards || !entry.cards.length)) {
                return entries.map((entry) => ({ ...entry, resolved: null }))
            }
            return entries.map((entry) => ({ ...entry, resolved: tryResolveWhiteCards(entry.cards ?? []) }))
        },
    },

    actions: {
        canCurrentPlayerKickPlayer(playerId: string) {
            return this.isHost && playerId !== this.currentPlayerId
        },
        isPlayerCzar(playerId: string): boolean {
            return playerId === this.currentRound?.cardSelector?.player
        },
        getCurrentPlayerWhiteCard(pack: string, cardId: number | string): ResolvedCard | null {
            return this.currentPlayerWhiteCardMap.get(`${pack}:${cardId}`) ?? null
        },
        getSelectedEntryForPlayerId(playerId: string | null): SelectedCardEntry | null {
            if (!playerId) return null
            return this.selectedEntriesForBoard.find((entry) => entry.playerId === playerId) ?? null
        },

        addPlayer(player: PlayerInput) {
            if (this.playerExists(player.id)) return
            this.players.push(normalizePlayer(player))
        },
        removePlayer(id: string) {
            if (!this.playerExists(id)) return
            this.players = this.players.filter((p) => p.id !== id)
        },
        updatePlayer(id: string, data: Partial<{ name: string; ready: boolean; points: number; language: string }>) {
            const player = this.getPlayer(id)
            if (!player) return
            Object.assign(player, data)
        },
        getPlayer(id: string): Player | null {
            return this.players.find(p => p.id === id) ?? null
        },
        playerExists(id: string): boolean {
            return this.getPlayer(id) !== null
        },
        setPlayers(players: PlayerInput[], ownCards?: WhiteCard[]) {
            const ownId = this.currentPlayerId
            const previousOwnCards = this.currentPlayer?.white_cards
            this.players = (players ?? []).map((p) => normalizePlayer(
                p.id === ownId
                    ? { ...p, white_cards: ownCards ?? p.white_cards ?? previousOwnCards ?? [] }
                    : p
            ))
        },
        setPhase(phase: string) {
            const prev = this.phase
            this.phase = phase
            if (phase !== 'czar-selection') this.czarSelection = null
            if (phase === 'lobby' && prev !== 'lobby') {
                this.resetGameRuntimeStateForLobby()
            }
        },
        resetGameRuntimeStateForLobby() {
            Object.assign(this, initialRuntimeState())
            lockBoostLastAt.clear()
        },
        async createLobby(hostName: string, language?: string, settings?: LobbySettingsInput) {
            const conn = useConnectionStore()
            const res = await conn.emitWithAck<{ lobbyId?: string; selectedPacks?: string[]; settings?: LobbySettingsInput; error?: string }>('room:create', { hostName, language, settings })
            if (res?.error) return res

            this.lobbyId = res.lobbyId ?? ''
            this.selectedPacks = res.selectedPacks ?? []
            this.setLobbySettings(res.settings)
            return res
        },

        applyServerState(res: Game) {
            if (!res) return
            this.lobbyId = res.lobbyId ?? this.lobbyId
            this.setPlayers(res.players ?? [], res.myCards ?? res.hand)
            this.selectedPacks = res.selectedPacks ?? []
            this.setLobbySettings(res.settings)
            this.host = res.host ?? ''
            this.phase = res.phase ?? this.phase
            if (res.config?.lockBoostCooldownMs != null) {
                this.config.lockBoostCooldownMs = res.config.lockBoostCooldownMs
            }
            if (res.config?.points) {
                this.points = res.config.points
            }

            if (typeof res.currentRoundNumber === 'number') {
                this.currentRoundNumber = res.currentRoundNumber
            }
            if (typeof res.gameRound === 'number') {
                this.currentGameRound = res.gameRound
            }
            if (res.currentRound !== undefined) {
                this.currentRound = res.currentRound ?? null
            }

            if (res.czarSelection !== undefined) this.setCzarSelection(res.czarSelection)

            if (res.phaseTimerPhase !== undefined || res.phaseTimerDurationMs !== undefined || res.phaseTimerExpiresAt !== undefined) {
                this.setPhaseTimer(res.phaseTimerPhase, res.phaseTimerDurationMs, res.phaseTimerExpiresAt)
            }
            if (res.roundTimerDurationMs !== undefined || res.roundTimerExpiresAt !== undefined) {
                this.setRoundTimer(res.roundTimerDurationMs, res.roundTimerExpiresAt)
            }

            if (
                this.roundStartedTick === 0
                && this.currentRoundNumber > 0
                && ['board', 'czar', 'czar-result'].includes(this.phase)
            ) {
                this.markRoundStarted()
            }
        },

        async requestState(event: 'room:join' | 'room:state', payload: Record<string, unknown>) {
            const res = await useConnectionStore().emitWithAck<Game>(event, payload)
            if (res.error) return res
            this.applyServerState(res)
            return res
        },
        joinLobby(code: string, name: string, language?: string, password?: string) {
            return this.requestState('room:join', { lobbyId: code, name, language, ...(password ? { password } : {}) })
        },
        rememberJoinPassword(lobbyId: string, password: string) {
            joinPasswords.set(lobbyId, password)
        },
        takeJoinPassword(lobbyId: string) {
            const password = joinPasswords.get(lobbyId) ?? ''
            joinPasswords.delete(lobbyId)
            return password
        },
        fetchState(lobbyId: string) {
            return this.requestState('room:state', { lobbyId })
        },

        async resyncState(id?: string): Promise<Ack> {
            const lobbyId = id ?? this.lobbyId
            const previousRound = this.currentRoundNumber
            const previousPhase = this.phase
            const res = await useConnectionStore().emitWithAck<Game>('room:state', { lobbyId }).catch(() => null)
            if (!res) return { error: 'timeout' }
            if (res.error) return { error: res.error }

            if (res.phase === 'lobby' && previousPhase !== 'lobby') this.resetGameRuntimeStateForLobby()
            this.applyServerState(res)
            if (previousRound > 0 && this.currentRoundNumber > previousRound) this.markRoundStarted()
            if (this.phase === 'board') {
                if (this.ownSelection) this.ownSelectionConfirmedTick += 1
                else this.ownSelectionMissingTick += 1
            }
            return { ok: true }
        },
        async resyncOnError(request: Promise<Ack>): Promise<Ack> {
            const res = await request.catch((): Ack => ({ error: 'timeout' }))
            if (res?.error) await this.resyncState()
            return res
        },

        resetLobby() {
            this.$reset()
            lockBoostLastAt.clear()
        },
        leaveLobby(lobbyId: string) {
            const conn = useConnectionStore()
            this.resetLobby()
            if (!conn.isConnected) return Promise.resolve<Ack>({})
            return conn.emitWithAck<Ack>('room:leave', { lobbyId }).catch((): Ack => ({ error: 'timeout' }))
        },
        confirmLeave() {
            const t = i18n.global.t
            return useUiStore().confirmActionAsync({
                title: t('leave_lobby'),
                message: t('leave_lobby_description'),
                confirmText: t('leave'),
                cancelText: t('stay'),
                destructive: true,
            })
        },
        async confirmLeaveLobby() {
            const failure = await router.replace({ name: 'main' })
            return !failure
        },

        async kickPlayer(lobbyId: string, playerId: string) {
            const conn = useConnectionStore()
            return conn.emitWithAck<Ack>('room:kick', { lobbyId, playerId })
        },

        async togglePack(packId: string) {
            const current = requestedPacks ?? this.selectedPacks
            const packs = current.includes(packId) ? current.filter((id) => id !== packId) : [...current, packId]
            const seq = ++packsUpdateSeq
            requestedPacks = packs
            await this.resyncOnError(useConnectionStore().emitWithAck<Ack>('packs:update', { lobbyId: this.lobbyId, packs }))
            if (seq === packsUpdateSeq) requestedPacks = null
        },

        setLobbySettings(settings?: LobbySettingsInput) {
            this.settings = { ...this.settings, ...(settings ?? {}) }
        },

        async updateLobbySettings(lobbyId: string, settings: LobbySettingsInput, password?: string) {
            if (!lobbyId || !settings) return { error: 'invalid_payload' }

            const conn = useConnectionStore()
            const res = await conn.emitWithAck<{ ok?: boolean; settings?: LobbySettingsInput; error?: string }>(
                'room:settings-update',
                { lobbyId, settings, ...(password ? { password } : {}) }
            )

            if (!res?.error) this.setLobbySettings(res?.settings)

            return res
        },

        async setReady(lobbyId: string, ready = true) {
            return useConnectionStore().emitWithAck<Ack>('player:ready', { lobbyId, ready })
        },

        async setPlayerLanguage(lobbyId: string, language: string) {
            if (!lobbyId || !language) return
            try {
                await useConnectionStore().emit('player:language', { lobbyId, language })
            } catch {
            }
        },

        markPhaseTimeout() {
            this.phaseTimeoutTick += 1
        },

        setPhaseTimer(phase?: string, durationMs?: number, expiresAt?: number) {
            this.phaseTimerPhase = phase ?? ''
            this.phaseTimerDurationMs = durationMs ?? 0
            this.phaseTimerExpiresAt = expiresAt ?? 0
        },

        setCurrentRound(round: RoundState | null) {
            this.currentRound = round
        },

        setCurrentRoundNumber(roundNumber?: number | null) {
            if (typeof roundNumber === 'number') this.currentRoundNumber = roundNumber
            else if (roundNumber === null) this.currentRoundNumber = 0
        },

        setCurrentGameRound(gameRound?: number | null) {
            if (typeof gameRound === 'number') this.currentGameRound = gameRound
            else if (gameRound === null) this.currentGameRound = 0
        },

        setRoundTimer(durationMs?: number, expiresAt?: number) {
            this.roundTimerDurationMs = durationMs ?? 0
            this.roundTimerExpiresAt = expiresAt ?? 0
        },

        markRoundStarted() {
            this.roundStartedTick += 1
        },

        markRoundTimeout() {
            this.roundTimeoutTick += 1
        },

        setCurrentPlayerCards(cards: WhiteCard[]) {
            const player = this.currentPlayer
            if (!player) return
            player.white_cards = cards ?? []
        },

        queueSelectedCards(cards: WhiteCard[]) {
            this.pendingSelectedCards = cards
            this.pendingSelectedCardTick += 1
        },
        clearPendingSelectedCards() {
            this.pendingSelectedCards = null
        },
        queueUnselectedCard(card: WhiteCard) {
            this.pendingUnselectedCard = card
            this.pendingUnselectedCardTick += 1
        },
        clearPendingUnselectedCard() {
            this.pendingUnselectedCard = null
        },
        queueSwapCard(card: WhiteCard) {
            this.pendingSwapCard = card
            this.pendingSwapCardTick += 1
        },
        clearPendingSwapCard() {
            this.pendingSwapCard = null
        },
        queueCzarSelectedEntry(entry: { playerId: string; cards?: WhiteCard[] | null }) {
            this.pendingCzarSelectedEntry = entry
            this.pendingCzarSelectedTick += 1
        },
        clearPendingCzarSelectedEntry() {
            this.pendingCzarSelectedEntry = null
        },

        recordCardSwapped(playerId: string) {
            if (!playerId) return
            this.lastSwappedPlayerId = playerId
            this.cardSwappedTick += 1
        },

        upsertRoundEntry(playerId: string, update: (prev: SelectedCardEntry | undefined) => SelectedCardEntry | null) {
            if (!this.currentRound) return
            const list = this.currentRound.playerSelectedCards ?? []
            const idx = list.findIndex((c) => c.playerId === playerId)
            const next = update(idx >= 0 ? list[idx] : undefined)
            if (!next) return
            if (idx >= 0) list[idx] = next
            else list.push(next)
            this.currentRound.playerSelectedCards = list
        },

        recordPlayerSelectedCard(payload: { playerId: string; cards?: WhiteCard[] | null; cardCount?: number; selectionLockDurationMs?: number; selectionLockExpiresAt?: number; sync?: boolean }) {
            this.upsertRoundEntry(payload.playerId, (prev) => {
                const entry: SelectedCardEntry = {
                    playerId: payload.playerId,
                    cards: payload.cards ?? prev?.cards ?? null,
                    locked: prev ? prev.locked : false,
                }
                const cardCount = payload.cardCount ?? prev?.cardCount
                if (cardCount !== undefined) entry.cardCount = cardCount
                return entry
            })
            this.lastSelectedCard = { playerId: payload.playerId, card: payload.cards?.[0] ?? null, action: 'selected', sync: payload.sync }
            this.selectedCardAnimTick += 1
            if (typeof payload.selectionLockDurationMs === 'number') {
                this.selectionLockDurationMs = payload.selectionLockDurationMs
            }
            if (typeof payload.selectionLockExpiresAt === 'number') {
                this.selectionLockExpiresAt = payload.selectionLockExpiresAt
            }
        },

        recordPlayerUnselectedCard(payload: { playerId: string; card?: WhiteCard | null }) {
            if (this.currentRound) {
                const list = this.currentRound.playerSelectedCards ?? []
                this.currentRound.playerSelectedCards = list.filter((c) => c.playerId !== payload.playerId)
            }
            this.lastSelectedCard = { playerId: payload.playerId, card: payload.card ?? null, action: 'unselected' }
            this.selectedCardAnimTick += 1
        },
        recordPlayerCardLocked(payload: { playerId: string }) {
            this.upsertRoundEntry(payload.playerId, (prev) => (prev ? { ...prev, locked: true } : null))
        },
        recordSelectionLockBoost(payload: { playerId: string; selectionLockDurationMs?: number; selectionLockExpiresAt?: number }) {
            this.lastSelectionLockBoost = payload
            this.selectionLockBoostTick += 1
        },
        recordCzarCursor(payload: { playerId?: string; x: number; y: number; visible?: boolean }) {
            this.czarCursor = payload
            this.czarCursorTick += 1
        },

        setCzarSelection(selection: CzarSelection | null) {
            const id = this.currentPlayerId
            const known = !!id && !!selection?.votedIds.includes(id) && this.czarSelection?.attempt === selection.attempt
            this.czarSelection = selection && {
                ...selection,
                myVote: selection.myVote ?? (id ? selection.votes?.[id] : null) ?? (known ? this.czarSelection?.myVote : null) ?? null,
            }
        },
        async voteForCzar(playerId: string) {
            const selection = this.czarSelection
            if (selection?.status !== 'voting' || selection.myVote) return
            selection.myVote = playerId
            await this.resyncOnError(useConnectionStore().emitWithAck<Ack>('czar:selection-vote', { lobbyId: this.lobbyId, playerId }))
        },

        resetCzarRating() {
            this.czarRating = emptyCzarRating()
            this.lastCzarRatingVote = null
        },
        startCzarRating(payload: { durationMs?: number; expiresAt?: number }) {
            this.czarRating = {
                ...emptyCzarRating(),
                active: true,
                durationMs: Number(payload?.durationMs) || 0,
                expiresAt: Number(payload?.expiresAt) || 0,
            }
            this.lastCzarRatingVote = null
            this.czarRatingStartedTick += 1
        },
        recordCzarRatingVote(payload: { playerId: string; vote: CzarRatingVote; up?: number; down?: number }) {
            if (!this.czarRating.active) return
            this.czarRating.votes[payload.playerId] = payload.vote
            if (typeof payload.up === 'number') this.czarRating.up = payload.up
            if (typeof payload.down === 'number') this.czarRating.down = payload.down
            if (payload.playerId === this.currentPlayerId) {
                this.czarRating.myVote = payload.vote
            }
            this.lastCzarRatingVote = { playerId: payload.playerId, vote: payload.vote }
            this.czarRatingVotedTick += 1
        },
        resolveCzarRating(payload: { result: 'win' | 'lose' | 'tie'; up?: number; down?: number; bonus?: number; scores?: RoundScore[] }) {
            if (this.currentRound && payload.scores) this.currentRound.scores = payload.scores
            this.czarRating.active = false
            this.czarRating.resolved = true
            this.czarRating.result = payload.result
            if (typeof payload.up === 'number') this.czarRating.up = payload.up
            if (typeof payload.down === 'number') this.czarRating.down = payload.down
            this.czarRating.bonus = Number(payload.bonus) || 0
            this.czarRatingResolvedTick += 1
        },
        submitCzarRatingVote(vote: CzarRatingVote) {
            if (!this.canRate) return
            if (this.hasRated) return
            this.czarRating.myVote = vote
            const request = useConnectionStore().emitWithAck<Ack>('czar:rating-vote', { lobbyId: this.lobbyId, vote })
            void request.catch((): Ack => ({ error: 'timeout' })).then((res) => {
                if (res?.error && res.error !== 'already_voted') this.czarRating.myVote = null
            })
        },
        async fillBlankCard(card: WhiteCard, text: string): Promise<Ack> {
            const request = useConnectionStore().emitWithAck<Ack>('player:card-fill', {
                lobbyId: this.lobbyId, card: { pack: card.pack, card_id: card.card_id }, text,
            })
            return request.catch((): Ack => ({ error: 'timeout' }))
        },
        requestLockBoost(playerId: string) {
            if (!this.lobbyId) return
            if (this.phase !== 'board') return
            if (this.isCurrentPlayerCzar) return

            const now = Date.now()
            const lastBoost = lockBoostLastAt.get(playerId) ?? 0
            if (now - lastBoost < (this.config?.lockBoostCooldownMs ?? 0)) return
            lockBoostLastAt.set(playerId, now)

            useConnectionStore().getSocketSafe()?.emit("player:card-lock-boost", { lobbyId: this.lobbyId, playerId })
        },
        async checkLobbyExists(lobbyId: string): Promise<boolean> {
            const code = String(lobbyId ?? '')
            if (!code) return false

            const conn = useConnectionStore()
            try {
                const res = await conn.emitWithAck<Ack>('room:exists', { lobbyId: code }, 2000)
                return !res?.error
            } catch {
                const res = await conn.emitWithAck<Ack>('room:state', { lobbyId: code })
                return !res?.error
            }
        },

        async fetchLobbyInfo(lobbyId: string): Promise<LobbyInfo | null> {
            try {
                const res = await useConnectionStore().emitWithAck<LobbyInfo>('room:exists', { lobbyId }, 2000)
                return res?.error ? null : res
            } catch {
                return null
            }
        },

        async fetchLobbyList(): Promise<LobbyListEntry[]> {
            const res = await useConnectionStore().emitWithAck<{ lobbies?: LobbyListEntry[]; error?: string }>('room:list', {})
            return res?.lobbies ?? []
        },

        goToGame(lobbyId: string) {
            const code = String(lobbyId ?? '')
            return router.push({ name: 'game', params: { id: code } })
        },

        setPacks(packs: string[]) {
            this.selectedPacks = packs ?? []
        },

        async startGame() {
            return useConnectionStore().emitWithAck('room:phase-set', { lobbyId: this.lobbyId, phase: 'starting' })
        },

        returnToLobby() {
            return this.setServerPhase('lobby')
        },

        requestNextRound() {
            return this.resyncOnError(useConnectionStore().emitWithAck<Ack>('round:next', { lobbyId: this.lobbyId }))
        },

        setServerPhase(phase: string) {
            return this.resyncOnError(useConnectionStore().emitWithAck<Ack>('room:phase-set', { lobbyId: this.lobbyId, phase }))
        },

        skipPhase() {
            return this.resyncOnError(useConnectionStore().emitWithAck<Ack>('dev:next-phase', { lobbyId: this.lobbyId }))
        },

        async spawnBot() {
            if (!this.lobbyId) return
            await useConnectionStore().emit('dev:spawn-bot', { lobbyId: this.lobbyId })
        },

        sendCzarCursor(pos: { x: number; y: number }, visible = true) {
            useConnectionStore().getSocketSafe()?.emit('czar:cursor-update', { lobbyId: this.lobbyId, x: pos.x, y: pos.y, visible })
        },
    },
})
