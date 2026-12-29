import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore, type CzarSelection, type LobbyListEntry, type PlayerInput, type RoundState, type SelectedCardEntry, type WhiteCard } from '@/store/LobbyStore'
import type { LobbySettingsInput } from '@/types/lobbySettings'
import { getBlackCardAnswerCount, loadCards } from '@/utils/cards'
import { resolvePacks } from '@/utils/packs'
import { serverNow } from '@/utils/serverClock'

export const PREVIEW_LOBBY_ID = '12345'
export const PREVIEW_POINTS = { czarPicked: 5, czarSelect: 1, cardSwapCost: 1, czarRatingBonus: 2 }
export const REVEAL_SECONDS = 8.3

const NAMES = ['Chiel', 'Sanne', 'Daan', 'Bo', 'Maximiliaan van den Berg', 'Fleur', 'Youssef', 'Lotte', 'Sem', 'Noor', 'Thijs', 'Eva', 'Milan', 'Jasmijn', 'Ruben']
const SCORES = [6, 11, 3, 8, 1, 5, 0, 14, 2, 7, 4, 9, 10, 3, 12]
const HAND_SIZE = 5
const CARD_NAMES = ['Sanne', 'Daan']

export const MAX_PREVIEW_PLAYERS = NAMES.length
export const ME = 0

export const playerId = (index: number) => (index === ME ? useConnectionStore().playerId ?? 'preview-me' : `preview-${index}`)

const packId = () => {
    const packs = resolvePacks()
    return (packs.find((pack) => pack.id === 'cm_base') ?? packs[0])?.id ?? ''
}

export const loadPreviewCards = () => loadCards([packId()])

export const blankCard = (text?: string): WhiteCard => ({ pack: '@blank', card_id: 1, blank: true, ...(text ? { text } : {}) })

export const whiteCard = (cardId: number): WhiteCard => ({ pack: packId(), card_id: cardId, names: CARD_NAMES })

const cardsPlayedBy = (index: number, count: number) =>
    Array.from({ length: count }, (_, i) => whiteCard(index === ME ? i : HAND_SIZE + index * 3 + i))

function blackCard(answers: number, skip = 0) {
    const pack = packId()
    for (let cardId = 0; ; cardId += 1) {
        const count = getBlackCardAnswerCount({ pack, card_id: cardId })
        if (!count) return { pack, card_id: 0, names: CARD_NAMES }
        if (count !== answers) continue
        if (skip-- <= 0) return { pack, card_id: cardId, names: CARD_NAMES }
    }
}

export type SeedOptions = {
    phase: string
    players: number
    host?: number
    ready?: number[]
    myPoints?: number
    blank?: WhiteCard
    waiting?: boolean
    packs?: string[]
    settings?: LobbySettingsInput
    round?: RoundState
}

export function seedLobby({ phase, players, host = ME, ready = [], myPoints, blank, waiting, packs = [], settings, round }: SeedOptions) {
    const lobby = useLobbyStore()
    const list: PlayerInput[] = NAMES.slice(0, players).map((name, index) => ({
        id: playerId(index),
        name,
        ready: ready.includes(index),
        points: index === ME ? myPoints ?? SCORES[index] : SCORES[index],
        eligibleFromRound: index === ME && waiting ? 4 : 1,
    }))
    lobby.applyServerState({
        lobbyId: PREVIEW_LOBBY_ID,
        host: playerId(host),
        players: list,
        phase,
        selectedPacks: packs,
        settings: { ...useConnectionStore().rules?.settings.defaults, ...settings },
        config: { points: PREVIEW_POINTS, lockBoostCooldownMs: 120 },
        myCards: Array.from({ length: HAND_SIZE }, (_, i) => (blank && i === 2 ? blank : whiteCard(i))),
        ...(round ? { currentRound: round, currentRoundNumber: 3, gameRound: 1 } : {}),
    })
}

export type RoundOptions = { czar: number; played?: number[]; locked?: number[]; answers?: number; open?: boolean; blackCardSkip?: number }

export function buildRound({ czar, played = [], locked = [], answers = 1, open = false, blackCardSkip }: RoundOptions): RoundState {
    const entry = (index: number): SelectedCardEntry => ({
        playerId: playerId(index),
        cards: open || index === ME ? cardsPlayedBy(index, answers) : null,
        cardCount: answers,
        locked: locked.includes(index),
    })
    return {
        cardSelector: { player: playerId(czar), selectedCard: null },
        blackCard: blackCard(answers, blackCardSkip),
        playerSelectedCards: played.map(entry),
    }
}

const CZAR_VOTE_MS = 30_000

export function askCzarQuestion(attempt = 1) {
    const lobby = useLobbyStore()
    lobby.setCzarSelection({
        question: { pack: packId(), question_id: attempt - 1 }, attempt, maxAttempts: 4,
        status: 'voting', votedIds: [], ranking: [], drawn: false,
    })
    lobby.setPhaseTimer('czar-selection', CZAR_VOTE_MS, serverNow() + CZAR_VOTE_MS)
    lobby.setPhase('czar-selection')
}

export function recordCzarVotes(votes: Record<number, number>, status: CzarSelection['status'] = 'voting', drawn = false) {
    const lobby = useLobbyStore()
    const selection = lobby.czarSelection
    if (!selection) return
    const byId = Object.fromEntries(Object.entries(votes)
        .filter(([voter, target]) => Math.max(Number(voter), target) < lobby.players.length)
        .map(([voter, target]) => [playerId(Number(voter)), playerId(target)]))
    const targets = Object.values(byId)
    lobby.setCzarSelection({
        ...selection, status, drawn, votedIds: Object.keys(byId),
        ...(status === 'voting' ? {} : {
            votes: byId,
            ranking: lobby.players
                .map(({ id }) => ({ playerId: id, votes: targets.filter((target) => target === id).length }))
                .sort((a, b) => b.votes - a.votes),
        }),
    })
}

export function startRoundTimer(durationMs = 60_000) {
    useLobbyStore().setRoundTimer(durationMs, serverNow() + durationMs)
}

export function showCzarPick(winnerId: string, { rating = true, autoPicked = false } = {}) {
    const lobby = useLobbyStore()
    const round = lobby.currentRound
    const entry = round?.playerSelectedCards.find((item) => item.playerId === winnerId)
    if (!round || !entry) return
    const czarId = round.cardSelector.player
    lobby.setCurrentRound({
        ...round,
        cardSelector: { player: czarId, selectedCard: { playerId: winnerId, cards: entry.cards }, autoPicked },
        scores: lobby.players.map(({ id, points = 0 }) => ({
            playerId: id,
            from: points,
            to: points + (id === winnerId ? PREVIEW_POINTS.czarPicked : 0) + (id === czarId && !autoPicked ? PREVIEW_POINTS.czarSelect : 0),
        })),
    })
    lobby.setPhase('czar-result')
    if (!rating) return
    const durationMs = 30_000
    lobby.startCzarRating({ durationMs, expiresAt: serverNow() + REVEAL_SECONDS * 1000 + durationMs })
}

export function vote(index: number, value: 'up' | 'down') {
    const lobby = useLobbyStore()
    const { up, down } = lobby.czarRating
    lobby.recordCzarRatingVote({
        playerId: playerId(index),
        vote: value,
        up: up + (value === 'up' ? 1 : 0),
        down: down + (value === 'down' ? 1 : 0),
    })
}

export function resolveRating() {
    const lobby = useLobbyStore()
    const { up, down } = lobby.czarRating
    const result = up === down ? 'tie' : up > down ? 'win' : 'lose'
    const bonus = result === 'win' ? PREVIEW_POINTS.czarRatingBonus : 0
    const czarId = lobby.currentRound?.cardSelector.player
    lobby.resolveCzarRating({
        result, up, down, bonus,
        scores: lobby.currentRound?.scores?.map((score) => (score.playerId === czarId ? { ...score, to: score.to + bonus } : score)),
    })
}

export function previewLobbyList(): LobbyListEntry[] {
    const packs = resolvePacks().map((pack) => pack.id)
    const entry = (lobbyId: string, data: Partial<LobbyListEntry>): LobbyListEntry => ({
        lobbyId, visibility: 'public', phase: 'lobby', started: false, joinable: true, full: false,
        playerCount: 3, maxPlayers: 10, packs: [], language: 'nl', ...data,
    })
    return [
        entry('48213', { packs: packs.slice(0, 1) }),
        entry('90517', { visibility: 'password', packs: packs.slice(0, 3), playerCount: 6 }),
        entry('33870', { phase: 'board', started: true, playerCount: 5 }),
        entry('71264', { full: true, joinable: false, playerCount: 10, packs }),
        entry('25098', { phase: 'czar', started: true, joinable: false, visibility: 'password', playerCount: 4 }),
        entry('60442', { playerCount: 1, maxPlayers: 15, packs: packs.slice(1, 3) }),
    ]
}
