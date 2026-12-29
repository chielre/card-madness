import { getPacks } from '../utils/packs.js'
import {
    buildCardsInHandsSet,
    buildWhitePool,
    countAnswerSlots,
    getPackCards,
    keyOf,
    pickFairWhiteCard,
    pickUniqueRandomBlackCard,
} from '../utils/cards.js'
import { pickRandom, pickRandomDistinct, secureRandomInt } from '../utils/random.js'
import { POINTS_CZAR_PICKED, POINTS_CZAR_SELECT, POINTS_CARD_SWAP_COST, POINTS_CZAR_RATING_BONUS } from '../config/points.js'
import { normalizeLobbySettings } from '../config/lobbySettings.js'
import { DEFAULT_LANGUAGE, HAND_SIZE, SUPPORTED_LANGUAGES } from '../config/cards.js'
import { LOBBY_CODE_ATTEMPTS, LOBBY_LIST_MAX_ENTRIES, MAX_LOBBIES } from '../config/limits.js'
import type { Games, Phase, Room, RoundState } from '../types/Room.js'
import type { RoomPlayer } from '../types/Player.js'
import type { BaseCard, PlayerSelectedCardEntry } from '../types/Cards.js'

export const PHASES: readonly Phase[] = ['lobby', 'starting', 'intro', 'board', 'czar', 'czar-result', 'results']

const TRANSITIONS: Record<Phase, ReadonlySet<Phase>> = {
    lobby: new Set(['starting']),
    starting: new Set(['intro']),
    intro: new Set(['board']),
    board: new Set(['czar']),
    czar: new Set(['czar-result']),
    'czar-result': new Set(['board', 'results']),
    results: new Set(['lobby']),
}

const ACTIVE_TURN_PHASES = new Set<Phase>(['board', 'czar', 'czar-result'])

export const normalizeLanguage = (language: unknown) => {
    const value = typeof language === 'string' ? language.trim() : ''
    return SUPPORTED_LANGUAGES.includes(value) ? value : DEFAULT_LANGUAGE
}

export const findPlayer = (game: Room | undefined, playerId: string) =>
    game?.players?.find((p) => p.id === playerId) ?? null

export const getCurrentRound = (game: Room | undefined): RoundState | null =>
    game?.rounds?.[game.currentRound] ?? null

export const getCzarId = (game: Room | undefined) => getCurrentRound(game)?.cardSelector?.player ?? null

const isPlayerEligibleForRound = (player: RoomPlayer, roundNumber: number) =>
    (Number(player?.eligibleFromRound) || 1) <= (Number(roundNumber) || 0)

export const getTurnPlayers = (game: Room) => {
    const czarId = getCzarId(game)
    return (game.players ?? []).filter((p) => p.id !== czarId && isPlayerEligibleForRound(p, game.currentRound))
}

export const getRatingAudience = (game: Room, czarId: string | null) =>
    (game?.players ?? []).filter((p) => p.id !== czarId)

export const hasHumanPlayers = (game: Room) => (game.players ?? []).some((p) => !p.isBot)

const createUniqueLobbyCode = (games: Games) => {
    for (let i = 0; i < LOBBY_CODE_ATTEMPTS; i += 1) {
        const code = String(secureRandomInt(10000, 100000))
        if (!games.has(code)) return code
    }
    return null
}

const newPlayer = (player: Pick<RoomPlayer, 'id' | 'name'> & Partial<RoomPlayer>, eligibleFromRound = 1): RoomPlayer => ({
    ready: false,
    ...player,
    language: normalizeLanguage(player.language),
    white_cards: [],
    eligibleFromRound,
    points: 0,
    pointsLost: 0,
    pointsLostThisRound: 0,
})

const DEFAULT_CARD_NAME_POOL = ['Alex', 'Sam', 'Jamie', 'Taylor', 'Jordan', 'Riley', 'Morgan', 'Casey', 'Robin', 'Avery']

const withCardNames = <T extends BaseCard>(game: Room, card: T, text: string): T & { names?: string[] } => {
    const slotCount = (text?.match(/:name/g) ?? []).length
    if (!slotCount) return { ...card }
    const playerNames = (game.players ?? []).map((p) => p.name).filter(Boolean)
    const pool = playerNames.length ? playerNames : DEFAULT_CARD_NAME_POOL
    return { ...card, names: Array.from({ length: slotCount }, () => pickRandom(pool)) }
}

const cardText = (game: Room, card: BaseCard, kind: 'black' | 'white') =>
    getPackCards(card.pack, game.language)?.[kind]?.[card.card_id] ?? ''

const sameCard = (a: BaseCard, b: BaseCard) => a?.pack === b?.pack && a?.card_id === b?.card_id

export const getRoundAnswerCount = (game: Room) => {
    const black = getCurrentRound(game)?.blackCard
    if (!black) return 1
    return Math.max(1, countAnswerSlots(cardText(game, black, 'black')))
}

export const pickRandomSet = (game: Room, player: RoomPlayer) =>
    pickRandomDistinct(player.white_cards ?? [], getRoundAnswerCount(game))

const getBoardContext = (games: Games, lobbyId: string, playerId: string) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' } as const
    if (game.phase !== 'board') return { error: 'round_not_active' } as const
    const round = getCurrentRound(game)
    if (!round) return { error: 'round_not_found' } as const
    const player = findPlayer(game, playerId)
    if (!player) return { error: 'player_not_found' } as const
    if (!isPlayerEligibleForRound(player, game.currentRound)) return { error: 'player_waiting' } as const
    if (round.cardSelector?.player === playerId) return { error: 'card_selector_cannot_select' } as const
    return { game, round, player }
}

const withoutUnprotectedPassword = (settings: Room['settings'], passwordHash: string | null) =>
    settings.visibility === 'password' && !passwordHash ? { ...settings, visibility: 'private' as const } : settings

export const banPlayer = (game: Room, playerId: string) => {
    const deviceId = findPlayer(game, playerId)?.deviceId
    game.bannedIds.push(playerId, ...(deviceId ? [deviceId] : []))
}

export const isBanned = (game: Room, { id, deviceId }: { id: string, deviceId?: string }) =>
    game.bannedIds.includes(id) || (!!deviceId && game.bannedIds.includes(deviceId))

export const createGame = ({ games, hostId, hostName, language, settings, passwordHash = null, deviceId }: {
    games: Games, hostId: string, hostName: string, language?: unknown, settings?: unknown, passwordHash?: string | null, deviceId?: string
}) => {
    if (games.size >= MAX_LOBBIES) return { error: 'server_full' }
    const lobbyId = createUniqueLobbyCode(games)
    if (!lobbyId) return { error: 'server_full' }

    const host = newPlayer({ id: hostId, name: hostName, language: language as string, deviceId })
    const normalized = normalizeLobbySettings(settings as any)
    const game: Room = {
        lobbyId,
        host: hostId,
        players: [host],
        language: host.language,
        phase: 'lobby',
        currentRound: 0,
        gameRound: 0,
        czarQueue: [],
        rounds: {},
        selectedPacks: [],
        settings: withoutUnprotectedPassword(normalized, passwordHash),
        passwordHash: normalized.visibility === 'password' ? passwordHash : null,
        createdAt: Date.now(),
        bannedIds: [],
    }
    games.set(lobbyId, game)
    return { game }
}

export const joinGame = ({ games, lobbyId, player }: {
    games: Games, lobbyId: string, player: Pick<RoomPlayer, 'id' | 'name'> & Partial<RoomPlayer>
}) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    const existing = findPlayer(game, player.id)
    if (existing) return { game, player: existing, alreadyJoined: true }
    if (game.players.length >= game.settings.maxPlayers) return { error: 'lobby_full' }

    const eligibleFromRound = ACTIVE_TURN_PHASES.has(game.phase) && game.currentRound > 0 ? game.currentRound + 1 : 1
    const joined = newPlayer(player, eligibleFromRound)
    game.players.push(joined)
    return { game, player: joined, alreadyJoined: false }
}

export const isPasswordProtected = (game: Room) => game.settings.visibility === 'password' && !!game.passwordHash

export const isJoinable = (game: Room) =>
    (game.settings.keepLobbyOpen || game.phase === 'lobby') && game.players.length < game.settings.maxPlayers

export const getListedLobbies = (games: Games) =>
    [...games.values()]
        .filter((game) => game.settings.visibility === 'public' || isPasswordProtected(game))
        .sort((a, b) => Number(a.phase !== 'lobby') - Number(b.phase !== 'lobby') || b.createdAt - a.createdAt)
        .slice(0, LOBBY_LIST_MAX_ENTRIES)

export const leaveGame = ({ games, lobbyId, playerId }: { games: Games, lobbyId: string, playerId: string }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }
    if (!findPlayer(game, playerId)) return { error: 'player_not_found' }

    const wasCzar = getCzarId(game) === playerId
    game.players = game.players.filter((p) => p.id !== playerId)
    game.czarQueue = (game.czarQueue ?? []).filter((id) => id !== playerId)

    const round = getCurrentRound(game)
    if (round && game.phase === 'board') {
        round.playerSelectedCards = (round.playerSelectedCards ?? []).filter((e) => e.playerId !== playerId)
    }

    if (!hasHumanPlayers(game)) {
        games.delete(lobbyId)
        return { deleted: true, game: null, wasCzar }
    }

    let hostChangedTo: string | null = null
    if (game.host === playerId) {
        game.host = game.players.find((p) => !p.isBot)?.id
        hostChangedTo = game.host
    }
    return { deleted: false, game, hostChangedTo, wasCzar }
}

export const setReady = ({ games, lobbyId, playerId, ready }: { games: Games, lobbyId: string, playerId: string, ready: boolean }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }
    const player = findPlayer(game, playerId)
    if (!player) return { error: 'player_not_found' }

    player.ready = !!ready
    return { game, player }
}

export const isEveryoneReady = (game: Room) =>
    (game.players?.length ?? 0) >= 2 && game.players.every((p) => p.ready)

export const cancelStartingPhase = ({ games, lobbyId }: { games: Games, lobbyId: string }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }
    if (game.phase !== 'starting') return { error: 'invalid_phase' }

    game.phase = 'lobby'
    game.players.forEach((player) => { player.ready = false })
    return { game }
}

export const setPlayerLanguage = ({ games, lobbyId, playerId, language }: { games: Games, lobbyId: string, playerId: string, language: unknown }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }
    const player = findPlayer(game, playerId)
    if (!player) return { error: 'player_not_found' }

    player.language = normalizeLanguage(language)
    return { game, player }
}

export const updateLobbySettings = ({ games, lobbyId, settings, passwordHash }: {
    games: Games, lobbyId: string, settings: object, passwordHash?: string
}) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    const next = normalizeLobbySettings({ ...game.settings, ...settings })
    const nextHash = next.visibility !== 'password' ? null : passwordHash ?? game.passwordHash
    if (next.visibility === 'password' && !nextHash) return { error: 'password_required' }

    game.settings = next
    game.passwordHash = nextHash
    return { game, settings: game.settings }
}

export const updatePacks = ({ games, lobbyId, packs }: { games: Games, lobbyId: string, packs: string[] }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    game.selectedPacks = [...new Set(packs)]
    return { game }
}

export const setPhase = ({ games, lobbyId, to }: { games: Games, lobbyId: string, to: Phase }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    if (!TRANSITIONS[game.phase]?.has(to)) {
        return { error: 'invalid_transition', from: game.phase, to }
    }
    if (to === 'starting' && (game.players?.length ?? 0) < 2) {
        return { error: 'not_enough_players' }
    }

    game.phase = to
    return { game }
}

export const dealHands = ({ games, lobbyId, playerIds = null }: { games: Games, lobbyId: string, playerIds?: string[] | null }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    const targets = playerIds ? game.players.filter((p) => playerIds.includes(p.id)) : game.players
    if (!targets.some((p) => (p.white_cards?.length ?? 0) < HAND_SIZE)) return { game }

    const pool = buildWhitePool(game, game.language)
    if ('error' in pool) return pool
    const used = buildCardsInHandsSet(game)

    for (const player of targets) {
        player.white_cards = player.white_cards ?? []
        while (player.white_cards.length < HAND_SIZE) {
            const picked = pickFairWhiteCard({ packIds: pool.packIds, cardsByPack: pool.cardsByPack, used })
            if (!picked) return { error: 'not_enough_white_cards' }
            used.add(keyOf(picked))
            player.white_cards.push(withCardNames(game, picked, cardText(game, picked, 'white')))
        }
    }
    return { game }
}

export const givePlayerHand = ({ games, lobbyId, playerId }: { games: Games, lobbyId: string, playerId: string }) => {
    const res = dealHands({ games, lobbyId, playerIds: [playerId] })
    if ('error' in res) return res
    return { game: res.game, player: findPlayer(res.game, playerId) }
}

export const prepareGame = ({ games, lobbyId }: { games: Games, lobbyId: string }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    if (!game.selectedPacks?.length) {
        game.selectedPacks = getPacks().map((p) => p.id)
    }

    game.rounds = {}
    game.currentRound = 0
    game.gameRound = 0
    game.czarQueue = []

    return dealHands({ games, lobbyId })
}

export const planNextTurn = ({ games, lobbyId }: { games: Games, lobbyId: string }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    const presentIds = new Set(game.players.map((p) => p.id))
    game.czarQueue = (game.czarQueue ?? []).filter((id) => presentIds.has(id))

    if (!game.czarQueue.length) {
        if ((Number(game.gameRound) || 0) >= game.settings.roundCount) return { done: true }
        game.gameRound = (Number(game.gameRound) || 0) + 1
        game.czarQueue = game.players.map((p) => p.id)
        if (!game.czarQueue.length) return { done: true }
    }

    const czarId = game.czarQueue.shift()
    const turn = (Number(game.currentRound) || 0) + 1
    return { done: false, turn, czarId, gameRound: game.gameRound }
}

export const setRound = ({ games, lobbyId, to, czarId }: { games: Games, lobbyId: string, to: number, czarId: string | null }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    game.rounds = game.rounds ?? {}
    const blackCard = pickUniqueRandomBlackCard(game, game.language)
    if (!blackCard) return { error: 'no_black_cards_left' }

    game.rounds[to] = {
        cardSelector: { player: czarId ?? game.players[0]?.id ?? null, selectedCard: {} },
        blackCard: withCardNames(game, blackCard, cardText(game, blackCard, 'black')),
        playerSelectedCards: [],
    }
    game.currentRound = to
    game.players.forEach((p) => { p.pointsLostThisRound = 0 })
    return { game, round: game.rounds[to] }
}

export const selectPlayerCard = ({ games, lobbyId, playerId, cards }: { games: Games, lobbyId: string, playerId: string, cards: BaseCard[] }) => {
    const ctx = getBoardContext(games, lobbyId, playerId)
    if ('error' in ctx) return ctx
    const { game, round, player } = ctx

    if (cards.length !== getRoundAnswerCount(game)) return { error: 'incomplete_set' }

    const selectedCards = []
    const seen = new Set<string>()
    for (const c of cards) {
        const match = player.white_cards?.find((hc) => sameCard(hc, c))
        if (!match) return { error: 'card_not_found' }
        if (seen.has(keyOf(match))) return { error: 'duplicate_card' }
        seen.add(keyOf(match))
        selectedCards.push(match)
    }

    round.playerSelectedCards = round.playerSelectedCards ?? []
    const index = round.playerSelectedCards.findIndex((e) => e.playerId === playerId)
    if (round.playerSelectedCards[index]?.locked) return { error: 'selection_locked' }

    const entry: PlayerSelectedCardEntry = { playerId, cards: selectedCards, locked: false }
    if (index >= 0) round.playerSelectedCards[index] = entry
    else round.playerSelectedCards.push(entry)

    return { game, round, playerSelectedCard: entry }
}

export const unselectPlayerCard = ({ games, lobbyId, playerId }: { games: Games, lobbyId: string, playerId: string }) => {
    const ctx = getBoardContext(games, lobbyId, playerId)
    if ('error' in ctx) return ctx
    const { game, round } = ctx

    if (round.playerSelectedCards?.find((e) => e.playerId === playerId)?.locked) return { error: 'selection_locked' }
    round.playerSelectedCards = (round.playerSelectedCards ?? []).filter((e) => e.playerId !== playerId)
    return { game, round, playerSelectedCard: { playerId } }
}

export const lockPlayerSelection = ({ games, lobbyId, playerId }: { games: Games, lobbyId: string, playerId: string }) => {
    const ctx = getBoardContext(games, lobbyId, playerId)
    if ('error' in ctx) return ctx
    const { game, round } = ctx

    const entry = round.playerSelectedCards?.find((e) => e.playerId === playerId)
    if (!entry) return { error: 'selection_not_found' }
    entry.locked = true
    return { game, round }
}

export const swapPlayerCard = ({ games, lobbyId, playerId, card }: { games: Games, lobbyId: string, playerId: string, card: BaseCard }) => {
    const ctx = getBoardContext(games, lobbyId, playerId)
    if ('error' in ctx) return ctx
    const { game, round, player } = ctx

    if (!game.settings.cardSwapEnabled) return { error: 'swap_disabled' }
    if ((Number(player.points) || 0) < POINTS_CARD_SWAP_COST) return { error: 'not_enough_points' }

    const index = (player.white_cards ?? []).findIndex((c) => sameCard(c, card))
    if (index < 0) return { error: 'card_not_found' }
    const inPlay = round.playerSelectedCards?.find((e) => e.playerId === playerId)?.cards ?? []
    if (inPlay.some((c) => sameCard(c, card))) return { error: 'card_in_play' }

    const pool = buildWhitePool(game, game.language)
    if ('error' in pool) return pool
    const picked = pickFairWhiteCard({ packIds: pool.packIds, cardsByPack: pool.cardsByPack, used: buildCardsInHandsSet(game) })
    if (!picked) return { error: 'not_enough_white_cards' }

    const newCard = withCardNames(game, picked, cardText(game, picked, 'white'))
    const [removed] = player.white_cards.splice(index, 1, newCard)
    player.points -= POINTS_CARD_SWAP_COST
    player.pointsLost = (Number(player.pointsLost) || 0) + POINTS_CARD_SWAP_COST
    player.pointsLostThisRound = (Number(player.pointsLostThisRound) || 0) + POINTS_CARD_SWAP_COST

    return { game, player, removed, newCard }
}

export const areAllNonSelectorPlayersSelected = (game: Room) => {
    if (game?.phase !== 'board') return false
    const round = getCurrentRound(game)
    if (!round) return false

    const turnPlayers = getTurnPlayers(game)
    if (!turnPlayers.length) return false
    const selectedIds = new Set((round.playerSelectedCards ?? []).map((e) => e.playerId))
    return turnPlayers.every((p) => selectedIds.has(p.id))
}

export const autoSelectMissingPlayerCards = ({ games, lobbyId }: { games: Games, lobbyId: string }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }
    const round = getCurrentRound(game)
    if (!round) return { error: 'round_not_found' }

    round.playerSelectedCards = round.playerSelectedCards ?? []
    const selectedIds = new Set(round.playerSelectedCards.map((e) => e.playerId))
    for (const player of getTurnPlayers(game)) {
        if (selectedIds.has(player.id)) continue
        const cards = pickRandomSet(game, player)
        if (cards.length) round.playerSelectedCards.push({ playerId: player.id, cards, locked: true })
    }
    return { game, round }
}

const awardCzarPick = (game: Room, round: RoundState, entry: PlayerSelectedCardEntry, auto: boolean) => {
    round.cardSelector.selectedCard = entry
    round.cardSelector.autoPicked = auto

    const winner = findPlayer(game, entry.playerId)
    if (winner) winner.points = (Number(winner.points) || 0) + POINTS_CZAR_PICKED
    const czar = auto ? null : findPlayer(game, round.cardSelector.player)
    if (czar) czar.points = (Number(czar.points) || 0) + POINTS_CZAR_SELECT
    return { game, round, selected: entry }
}

export const pickCzarCard = ({ games, lobbyId, playerId, entry }: { games: Games, lobbyId: string, playerId: string, entry: { playerId: string } }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }
    if (game.phase !== 'czar') return { error: 'invalid_phase' }
    const round = getCurrentRound(game)
    if (!round) return { error: 'round_not_found' }
    if (round.cardSelector?.player !== playerId) return { error: 'not_card_selector' }
    if (round.cardSelector.selectedCard && 'playerId' in round.cardSelector.selectedCard) return { error: 'already_selected' }

    const match = round.playerSelectedCards?.find((e) => e.playerId === entry?.playerId)
    if (!match) return { error: 'card_not_found' }
    return awardCzarPick(game, round, match, false)
}

export const autoPickCzarCard = ({ games, lobbyId }: { games: Games, lobbyId: string }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }
    if (game.phase !== 'czar') return { error: 'invalid_phase' }
    const round = getCurrentRound(game)
    if (!round) return { error: 'round_not_found' }

    const picked = pickRandom(round.playerSelectedCards ?? [])
    if (!picked) {
        round.cardSelector.autoPicked = true
        return { game, round, selected: null }
    }
    return awardCzarPick(game, round, picked, true)
}

export const finalizeRound = ({ games, lobbyId }: { games: Games, lobbyId: string }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }
    const round = getCurrentRound(game)
    if (!round) return { error: 'round_not_found' }

    const updatedPlayerIds: string[] = []
    for (const entry of round.playerSelectedCards ?? []) {
        const player = findPlayer(game, entry.playerId)
        if (!player || !entry.cards?.length) continue
        const playedKeys = new Set(entry.cards.map(keyOf))
        player.white_cards = (player.white_cards ?? []).filter((c) => !playedKeys.has(keyOf(c)))
        updatedPlayerIds.push(player.id)
    }

    const dealRes = dealHands({ games, lobbyId, playerIds: updatedPlayerIds })
    if ('error' in dealRes) return dealRes
    return { game, round, updatedPlayerIds }
}

export const recordCzarRatingVote = ({ games, lobbyId, playerId, vote }: { games: Games, lobbyId: string, playerId: string, vote: unknown }) => {
    if (vote !== 'up' && vote !== 'down') return { error: 'invalid_vote' }

    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }
    if (game.phase !== 'czar-result') return { error: 'invalid_phase' }

    const round = getCurrentRound(game)
    const rating = round?.czarRating
    if (!rating?.active) return { error: 'rating_not_active' }
    if (rating.resolved) return { error: 'rating_resolved' }

    const czarId = round.cardSelector?.player
    if (playerId === czarId) return { error: 'czar_cannot_vote' }
    if (!findPlayer(game, playerId)) return { error: 'player_not_found' }
    if (rating.votes[playerId]) return { error: 'already_voted' }

    rating.votes[playerId] = vote
    if (vote === 'up') rating.up += 1
    else rating.down += 1

    const audience = getRatingAudience(game, czarId)
    const allVoted = audience.length > 0 && audience.every((p) => rating.votes[p.id])
    return { game, round, up: rating.up, down: rating.down, allVoted }
}

export const resolveCzarRating = ({ games, lobbyId }: { games: Games, lobbyId: string }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    const round = getCurrentRound(game)
    const rating = round?.czarRating
    if (!rating) return { error: 'no_rating' }
    if (rating.resolved) return { alreadyResolved: true }

    const { up, down } = rating
    const result = up > down ? 'win' : down > up ? 'lose' : 'tie'
    const bonus = result === 'win' ? POINTS_CZAR_RATING_BONUS : 0
    const czarId = round.cardSelector?.player

    const czar = bonus > 0 ? findPlayer(game, czarId) : null
    if (czar) czar.points = (Number(czar.points) || 0) + bonus

    Object.assign(rating, { active: false, resolved: true, result, bonus })
    return { game, round, result, up, down, bonus, czarId }
}

export const resetGameForLobby = ({ games, lobbyId }: { games: Games, lobbyId: string }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    game.currentRound = 0
    game.gameRound = 0
    game.czarQueue = []
    game.rounds = {}
    game.selectedPacks = []
    game.players = game.players.map((player) => ({
        ...player,
        ready: false,
        white_cards: [],
        eligibleFromRound: 1,
        points: 0,
        pointsLost: 0,
        pointsLostThisRound: 0,
    }))
    return { game }
}
