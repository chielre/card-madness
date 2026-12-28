import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { FIXTURE_PACKS_DIR, FIXTURE_MULTI_PACKS_DIR } from './helpers.mjs'

const packsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-unit-packs-'))
fs.cpSync(FIXTURE_PACKS_DIR, packsDir, { recursive: true })
fs.cpSync(FIXTURE_MULTI_PACKS_DIR, packsDir, { recursive: true })
process.env.PACKS_DIR = packsDir

let gs, cards, settingsCfg
before(async () => {
    gs = await import('../dist/services/gameService.js')
    cards = await import('../dist/utils/cards.js')
    settingsCfg = await import('../dist/config/lobbySettings.js')
})
after(() => fs.rmSync(packsDir, { recursive: true, force: true }))

const newLobby = (games, names = ['A', 'B', 'C'], packs = ['test_pack']) => {
    const { game } = gs.createGame({ games, hostId: names[0], hostName: names[0], language: 'en', settings: {} })
    for (const id of names.slice(1)) gs.joinGame({ games, lobbyId: game.lobbyId, player: { id, name: id, ready: false, language: 'en' } })
    game.selectedPacks = packs
    return game
}

test('normalizeLobbySettings clamps, defaults and ignores wrong types', () => {
    const n = settingsCfg.normalizeLobbySettings
    assert.deepEqual(n(undefined), settingsCfg.DEFAULT_LOBBY_SETTINGS)
    const s = n({ roundCount: 99, roundTimeMs: 1, keepLobbyOpen: 'yes', czarRatingTimeMs: 'abc', selectionLockTimeMs: 2500.6 })
    assert.equal(s.roundCount, 8)
    assert.equal(s.roundTimeMs, 40000)
    assert.equal(s.keepLobbyOpen, true)
    assert.equal(s.czarRatingTimeMs, settingsCfg.DEFAULT_LOBBY_SETTINGS.czarRatingTimeMs)
    assert.equal(s.selectionLockTimeMs, 2501)
})

test('setPhase follows the transition map', () => {
    const phases = ['lobby', 'starting', 'intro', 'board', 'czar', 'czar-result', 'results']
    const legal = new Set(['lobby>starting', 'starting>intro', 'intro>board', 'board>czar', 'czar>czar-result', 'czar-result>board', 'czar-result>results', 'results>lobby'])
    for (const from of phases) {
        for (const to of phases) {
            const games = new Map()
            const game = newLobby(games, ['A', 'B'])
            game.phase = from
            const res = gs.setPhase({ games, lobbyId: game.lobbyId, to })
            assert.equal(!res.error, legal.has(`${from}>${to}`), `${from} → ${to}`)
        }
    }
    const games = new Map()
    const solo = newLobby(games, ['A'])
    assert.equal(gs.setPhase({ games, lobbyId: solo.lobbyId, to: 'starting' }).error, 'not_enough_players')
})

test('planNextTurn: 3 players × 2 game rounds = 6 turns, leavers skipped, joiners wait', () => {
    const games = new Map()
    const game = newLobby(games)
    game.settings.roundCount = 2
    const czars = []
    for (;;) {
        const plan = gs.planNextTurn({ games, lobbyId: game.lobbyId })
        if (plan.done) break
        czars.push(plan.czarId)
        game.currentRound = plan.turn
    }
    assert.deepEqual(czars, ['A', 'B', 'C', 'A', 'B', 'C'])

    const games2 = new Map()
    const g2 = newLobby(games2)
    const first = gs.planNextTurn({ games: games2, lobbyId: g2.lobbyId })
    g2.currentRound = first.turn
    g2.phase = 'board'
    g2.players = g2.players.filter((p) => p.id !== 'B')
    gs.joinGame({ games: games2, lobbyId: g2.lobbyId, player: { id: 'D', name: 'D', ready: false, language: 'en' } })
    const second = gs.planNextTurn({ games: games2, lobbyId: g2.lobbyId })
    assert.equal(second.czarId, 'C')
    assert.equal(g2.players.find((p) => p.id === 'D').eligibleFromRound, 2)
})

const boardGame = async () => {
    const games = new Map()
    const game = newLobby(games)
    await gs.prepareGame({ games, lobbyId: game.lobbyId })
    const plan = gs.planNextTurn({ games, lobbyId: game.lobbyId })
    game.phase = 'board'
    gs.setRound({ games, lobbyId: game.lobbyId, to: plan.turn, czarId: plan.czarId })
    return { games, game }
}

test('prepareGame deals 5 unique cards to every player', async () => {
    const { game } = await boardGame()
    const keys = game.players.flatMap((p) => p.white_cards.map((c) => `${c.pack}:${c.card_id}`))
    assert.ok(game.players.every((p) => p.white_cards.length === 5))
    assert.equal(new Set(keys).size, keys.length)
})

test('selectPlayerCard validates the set', async () => {
    const { games, game } = await boardGame()
    const lobbyId = game.lobbyId
    const b = game.players.find((p) => p.id === 'B')
    assert.equal(gs.selectPlayerCard({ games, lobbyId, playerId: 'A', cards: [game.players[0].white_cards[0]] }).error, 'card_selector_cannot_select')
    assert.equal(gs.selectPlayerCard({ games, lobbyId, playerId: 'B', cards: [] }).error, 'incomplete_set')
    assert.equal(gs.selectPlayerCard({ games, lobbyId, playerId: 'B', cards: [b.white_cards[0], b.white_cards[1]] }).error, 'incomplete_set')
    assert.ok(gs.selectPlayerCard({ games, lobbyId, playerId: 'B', cards: [b.white_cards[0]] }).game)
    gs.lockPlayerSelection({ games, lobbyId, playerId: 'B' })
    assert.equal(gs.selectPlayerCard({ games, lobbyId, playerId: 'B', cards: [b.white_cards[1]] }).error, 'selection_locked')
    gs.joinGame({ games, lobbyId, player: { id: 'D', name: 'D', ready: false, language: 'en' } })
    assert.equal(gs.selectPlayerCard({ games, lobbyId, playerId: 'D', cards: [{ pack: 'test_pack', card_id: 0 }] }).error, 'player_waiting')
})

test('czar rating: vote rules, win/lose/tie and bonus', () => {
    for (const [votes, result, bonus] of [[['up', 'up'], 'win', 2], [['down', 'down'], 'lose', 0], [['up', 'down'], 'tie', 0]]) {
        const games = new Map()
        const game = newLobby(games)
        game.phase = 'czar-result'
        game.currentRound = 1
        game.rounds = { 1: { cardSelector: { player: 'A', selectedCard: {} }, blackCard: null, playerSelectedCards: [], czarRating: { active: true, votes: {}, up: 0, down: 0, resolved: false } } }
        const lobbyId = game.lobbyId
        assert.equal(gs.recordCzarRatingVote({ games, lobbyId, playerId: 'A', vote: 'up' }).error, 'czar_cannot_vote')
        assert.equal(gs.recordCzarRatingVote({ games, lobbyId, playerId: 'B', vote: 'meh' }).error, 'invalid_vote')
        const r1 = gs.recordCzarRatingVote({ games, lobbyId, playerId: 'B', vote: votes[0] })
        assert.equal(r1.allVoted, false)
        assert.equal(gs.recordCzarRatingVote({ games, lobbyId, playerId: 'B', vote: 'up' }).error, 'already_voted')
        assert.equal(gs.recordCzarRatingVote({ games, lobbyId, playerId: 'C', vote: votes[1] }).allVoted, true)
        const res = gs.resolveCzarRating({ games, lobbyId })
        assert.equal(res.result, result)
        assert.equal(res.bonus, bonus)
        assert.equal(game.players.find((p) => p.id === 'A').points, bonus)
    }
})

test('countAnswerSlots / pickUniqueRandomBlackCard skip used and >3-slot cards', () => {
    assert.equal(cards.countAnswerSlots('a :answer b :answer'), 2)
    assert.equal(cards.countAnswerSlots(''), 0)
    const games = new Map()
    const game = newLobby(games, ['A', 'B'], ['multi_pack'])
    game.rounds = {}
    const seen = []
    for (let i = 0; i < 2; i++) {
        const card = cards.pickUniqueRandomBlackCard(game, 'en')
        assert.ok(card)
        assert.notEqual(card.card_id, 1, 'the 4-answer card is never drawn')
        seen.push(card.card_id)
        game.rounds[i + 1] = { blackCard: card }
    }
    assert.deepEqual(seen.sort(), [0, 2])
    assert.equal(cards.pickUniqueRandomBlackCard(game, 'en'), null)
})

test('languages are whitelisted (no path tricks, bounded cache)', () => {
    const games = new Map()
    assert.equal(gs.createGame({ games, hostId: 'A', hostName: 'A', language: '../../x' }).game.language, 'nl')
    assert.equal(gs.createGame({ games, hostId: 'B', hostName: 'B', language: 'en' }).game.language, 'en')
    assert.equal(gs.normalizeLanguage({}), 'nl')
})

test('lobby caps: duplicate join is a no-op, full lobby is refused', () => {
    const games = new Map()
    const game = newLobby(games, ['A', 'B'])
    const again = gs.joinGame({ games, lobbyId: game.lobbyId, player: { id: 'B', name: 'B' } })
    assert.equal(again.alreadyJoined, true)
    assert.equal(game.players.length, 2)
    for (let i = 0; i < 20; i++) gs.joinGame({ games, lobbyId: game.lobbyId, player: { id: `P${i}`, name: 'P' } })
    assert.equal(game.players.length, settingsCfg.DEFAULT_LOBBY_SETTINGS.maxPlayers)
    assert.equal(gs.joinGame({ games, lobbyId: game.lobbyId, player: { id: 'Z', name: 'Z' } }).error, 'lobby_full')
})

test('visibility and maxPlayers are normalized', () => {
    const n = settingsCfg.normalizeLobbySettings
    assert.equal(n({}).visibility, 'private')
    assert.equal(n({ visibility: 'secret' }).visibility, 'private')
    assert.equal(n({ visibility: 'public' }).visibility, 'public')
    assert.equal(n({ maxPlayers: 1 }).maxPlayers, 3)
    assert.equal(n({ maxPlayers: 99 }).maxPlayers, 15)
})

test('a password lobby needs a password hash', () => {
    const games = new Map()
    const { game } = gs.createGame({ games, hostId: 'A', hostName: 'A', settings: { visibility: 'password' } })
    assert.equal(game.settings.visibility, 'private')
    assert.equal(gs.updateLobbySettings({ games, lobbyId: game.lobbyId, settings: { visibility: 'password' } }).error, 'password_required')
    assert.equal(game.settings.visibility, 'private')
    gs.updateLobbySettings({ games, lobbyId: game.lobbyId, settings: { visibility: 'password' }, passwordHash: 'h' })
    assert.equal(game.passwordHash, 'h')
    gs.updateLobbySettings({ games, lobbyId: game.lobbyId, settings: { visibility: 'public' } })
    assert.equal(game.passwordHash, null)
})

test('getListedLobbies: public and password lobbies only, open lobbies first', () => {
    const games = new Map()
    const make = (visibility, passwordHash = null) =>
        gs.createGame({ games, hostId: visibility, hostName: 'X', settings: { visibility }, passwordHash }).game
    make('private')
    const pub = make('public')
    const locked = make('password', 'h')
    pub.phase = 'board'
    const listed = gs.getListedLobbies(games)
    assert.deepEqual(listed.map((g) => g.lobbyId), [locked.lobbyId, pub.lobbyId])
})

test('a lobby without players gets the first human joiner as host', () => {
    const games = new Map()
    const { game } = gs.createGame({ games, settings: { visibility: 'public' } })
    assert.equal(game.host, null)
    gs.joinGame({ games, lobbyId: game.lobbyId, player: { id: 'bot-1', name: 'Bot', isBot: true } })
    assert.equal(game.host, null)
    gs.joinGame({ games, lobbyId: game.lobbyId, player: { id: 'H', name: 'H' } })
    assert.equal(game.host, 'H')
})

test('leaveGame: host goes to a human, a bot-only lobby is deleted', () => {
    const games = new Map()
    const game = newLobby(games, ['A'])
    gs.joinGame({ games, lobbyId: game.lobbyId, player: { id: 'bot-1', name: 'Bot', isBot: true } })
    gs.joinGame({ games, lobbyId: game.lobbyId, player: { id: 'B', name: 'B' } })
    const res = gs.leaveGame({ games, lobbyId: game.lobbyId, playerId: 'A' })
    assert.equal(res.hostChangedTo, 'B')
    const last = gs.leaveGame({ games, lobbyId: game.lobbyId, playerId: 'B' })
    assert.equal(last.deleted, true)
    assert.equal(games.has(game.lobbyId), false)
})

test('swapPlayerCard deals first: a failed deal costs nothing (B11)', async () => {
    const { games, game } = await boardGame()
    const b = game.players.find((p) => p.id === 'B')
    b.points = 3
    const card = b.white_cards[0]
    const ok = gs.swapPlayerCard({ games, lobbyId: game.lobbyId, playerId: 'B', card })
    assert.ok(ok.newCard)
    assert.equal(b.points, 2)
    assert.equal(b.white_cards.length, 5)
    assert.ok(!b.white_cards.some((c) => c.card_id === card.card_id && c.pack === card.pack))

    const hoarder = game.players.find((p) => p.id === 'C')
    const inHands = new Set(game.players.flatMap((p) => p.white_cards.map((c) => c.card_id)))
    for (let id = 0; id < 80; id++) if (!inHands.has(id)) hoarder.white_cards.push({ pack: 'test_pack', card_id: id })
    const before = [...b.white_cards]
    const failed = gs.swapPlayerCard({ games, lobbyId: game.lobbyId, playerId: 'B', card: b.white_cards[0] })
    assert.equal(failed.error, 'not_enough_white_cards')
    assert.equal(b.points, 2)
    assert.deepEqual(b.white_cards, before)
})

test('czar picks: manual = winner +5 / czar +1, auto = winner +5 only', async () => {
    for (const auto of [false, true]) {
        const { games, game } = await boardGame()
        const lobbyId = game.lobbyId
        const b = game.players.find((p) => p.id === 'B')
        gs.selectPlayerCard({ games, lobbyId, playerId: 'B', cards: [b.white_cards[0]] })
        game.phase = 'czar'
        const res = auto
            ? gs.autoPickCzarCard({ games, lobbyId })
            : gs.pickCzarCard({ games, lobbyId, playerId: 'A', entry: { playerId: 'B' } })
        assert.equal(res.selected.playerId, 'B')
        assert.equal(b.points, 5)
        assert.equal(game.players.find((p) => p.id === 'A').points, auto ? 0 : 1)
        assert.equal(game.rounds[game.currentRound].cardSelector.autoPicked, auto)
    }
})
