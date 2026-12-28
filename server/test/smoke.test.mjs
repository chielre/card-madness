import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, client, ack, waitFor, eventsOf, lastOf, handOf, closeAll, sleep } from './helpers.mjs'

test('smoke: full game cycle', async (t) => {
    const server = await startServer()
    const s = {}
    t.after(async () => {
        closeAll(s.a, s.b, s.c)
        await server.stop()
    })

    await t.test('1. create (settings are clamped)', async () => {
        s.a = await client(server.url)
        const res = await ack(s.a, 'room:create', { hostName: 'A', language: 'en', settings: { roundCount: 99 } })
        assert.match(res.lobbyId, /^\d{5}$/)
        assert.equal(res.settings.roundCount, 8)
        assert.equal(res.phase, 'lobby')
        s.lobbyId = res.lobbyId
    })

    await t.test('start with 1 player → not_enough_players', async () => {
        const res = await ack(s.a, 'room:phase-set', { lobbyId: s.lobbyId, phase: 'starting' })
        assert.equal(res.error, 'not_enough_players')
    })

    await t.test('2. join', async () => {
        s.b = await client(server.url)
        const joined = waitFor(s.a, 'room:player-joined')
        const res = await ack(s.b, 'room:join', { lobbyId: s.lobbyId, name: 'B', language: 'en' })
        assert.equal(res.players.length, 2)
        assert.equal(res.phase, 'lobby')
        assert.equal((await joined).id, s.b.id)
        const bad = await ack(s.b, 'room:join', { lobbyId: '00000', name: 'B', language: 'en' })
        assert.equal(bad.error, 'not_found')
    })

    await t.test('3. settings (host only, clamped, broadcast)', async () => {
        const denied = await ack(s.b, 'room:settings-update', { lobbyId: s.lobbyId, settings: { roundCount: 3 } })
        assert.equal(denied.error, 'not_host')
        const updatedB = waitFor(s.b, 'room:settings-updated')
        const res = await ack(s.a, 'room:settings-update', {
            lobbyId: s.lobbyId,
            settings: { roundCount: 1, selectionLockTimeMs: 2000, czarRatingTimeMs: 10000, czarPickTimeMs: 1 },
        })
        assert.equal(res.ok, true)
        assert.equal(res.settings.roundCount, 1)
        assert.equal(res.settings.czarPickTimeMs, 40000)
        assert.equal((await updatedB).settings.selectionLockTimeMs, 2000)
    })

    await t.test('4. packs (host only, echoed to everyone)', async () => {
        const updatedA = waitFor(s.a, 'packs:updated')
        const updatedB = waitFor(s.b, 'packs:updated')
        const res = await ack(s.a, 'packs:update', { lobbyId: s.lobbyId, packs: ['test_pack'] })
        assert.deepEqual(res, { ok: true, packs: ['test_pack'] })
        assert.deepEqual((await updatedB).packs, ['test_pack'])
        assert.deepEqual((await updatedA).packs, ['test_pack'])
    })

    await t.test('5. start → starting countdown', async () => {
        const timer = waitFor(s.b, 'room:phase-timer')
        const res = await ack(s.a, 'room:phase-set', { lobbyId: s.lobbyId, phase: 'starting' })
        assert.ok(!res.error)
        const t1 = await timer
        assert.equal(t1.phase, 'starting')
        assert.equal(t1.durationMs, 52000)
    })

    await t.test('6. ready + deal → board', async () => {
        s.boardStartIdx = s.a.log.length
        const startedA = waitFor(s.a, 'board:round-started')
        await ack(s.a, 'player:ready', { lobbyId: s.lobbyId, ready: true })
        await ack(s.b, 'player:ready', { lobbyId: s.lobbyId, ready: true })
        const started = await startedA
        assert.equal(started.durationMs, 60000)
        assert.equal(started.roundNumber, 1)
        assert.equal(started.currentRound.cardSelector.player, s.a.id, 'first czar is the host')
        await sleep(100)
        assert.equal(handOf(s.a).length, 5)
        assert.equal(handOf(s.b).length, 5)
        const phases = eventsOf(s.a, 'room:phase-changed').map((p) => p.phase)
        assert.deepEqual(phases.slice(-3), ['starting', 'intro', 'board'])
    })

    await t.test('privacy: A never receives B\'s hand in room:players-changed', () => {
        const last = lastOf(s.a, 'room:players-changed')
        const bInList = last.players.find((p) => p.id === s.b.id)
        assert.equal(bInList.white_cards, undefined)
    })

    await t.test('B2: no stray board:round-timer events (round timer comes with board:round-started)', () => {
        assert.equal(eventsOf(s.a, 'board:round-timer', s.boardStartIdx).length, 0)
    })

    await t.test('own hand stays visible to its owner, others only see handSize', async () => {
        const state = await ack(s.b, 'room:state', { lobbyId: s.lobbyId })
        assert.equal(state.players.find((p) => p.id === s.b.id).white_cards.length, 5)
        assert.equal(state.players.find((p) => p.id === s.a.id).white_cards, undefined)
        assert.equal(state.players.find((p) => p.id === s.a.id).handSize, 5)
        assert.deepEqual(state.myCards, handOf(s.b))
        assert.deepEqual(state.config.points, { czarPicked: 5, czarSelect: 1, cardSwapCost: 1, czarRatingBonus: 2 })
    })

    await t.test('7. turn 1: B plays and locks → czar phase', async () => {
        const handB = handOf(s.b)
        const czarSelect = await ack(s.a, 'player:card-selected', { lobbyId: s.lobbyId, cards: [handOf(s.a)[0]] })
        assert.equal(czarSelect.error, 'card_selector_cannot_select')
        const wrong = await ack(s.b, 'player:card-selected', { lobbyId: s.lobbyId, cards: [{ pack: 'test_pack', card_id: 9999 }] })
        assert.equal(wrong.error, 'card_not_found')

        const selected = waitFor(s.a, 'board:player-card-selected', (p) => p.playerId === s.b.id)
        const ok = await ack(s.b, 'player:card-selected', { lobbyId: s.lobbyId, cards: [handB[0]] })
        assert.equal(ok.ok, true)
        await selected
        s.playedByB = handB[0]

        const czarPhase = waitFor(s.a, 'room:phase-changed', (p) => p.phase === 'czar')
        const locked = waitFor(s.a, 'board:player-card-locked', (p) => p.playerId === s.b.id)
        await ack(s.b, 'player:card-lock-boost', { lobbyId: s.lobbyId, playerId: s.b.id })
        await sleep(150)
        const boost2 = await ack(s.b, 'player:card-lock-boost', { lobbyId: s.lobbyId, playerId: s.b.id })
        assert.equal(boost2.locked, true)
        await locked
        await czarPhase
        await sleep(100)
        const round = lastOf(s.a, 'board:round-updated').currentRound
        assert.equal(round.playerSelectedCards.length, 1)
        assert.equal(round.playerSelectedCards[0].playerId, s.b.id)
    })

    await t.test('8. czar pick + audience rating', async () => {
        const result = waitFor(s.b, 'room:phase-changed', (p) => p.phase === 'czar-result')
        const ratingStarted = waitFor(s.b, 'czar:rating-started')
        const res = await ack(s.a, 'czar:card-selected', { lobbyId: s.lobbyId, entry: { playerId: s.b.id } })
        assert.equal(res.ok, true)
        await result
        assert.equal((await ratingStarted).startsInMs, 8100)

        const ratingResult = waitFor(s.a, 'czar:rating-result')
        const vote = await ack(s.b, 'czar:rating-vote', { lobbyId: s.lobbyId, vote: 'up' })
        assert.equal(vote.ok, true)
        const r = await ratingResult
        assert.equal(r.result, 'win')
        assert.equal(r.bonus, 2)

        const state = await ack(s.a, 'room:state', { lobbyId: s.lobbyId })
        const points = Object.fromEntries(state.players.map((p) => [p.id, p.points]))
        assert.equal(points[s.b.id], 5)
        assert.equal(points[s.a.id], 3)
        const handB = handOf(s.b)
        assert.equal(handB.length, 5)
        assert.ok(!handB.some((c) => c.pack === s.playedByB.pack && c.card_id === s.playedByB.card_id))
    })

    await t.test('9. next turn (czar only)', async () => {
        const denied = await ack(s.b, 'round:next', { lobbyId: s.lobbyId })
        assert.equal(denied.error, 'not_card_selector')
        const started = waitFor(s.a, 'board:round-started')
        const res = await ack(s.a, 'round:next', { lobbyId: s.lobbyId })
        assert.equal(res.ok, true)
        assert.equal(res.round, 2)
        const st = await started
        assert.equal(st.currentRound.cardSelector.player, s.b.id)
        await sleep(100)
        const players = lastOf(s.a, 'room:players-changed').players
        const points = Object.fromEntries(players.map((p) => [p.id, p.points]))
        assert.equal(points[s.a.id], 3)
        assert.equal(points[s.b.id], 5)
    })

    await t.test('10. czar timeout auto-picks a set', async () => {
        s.timeoutIdx = s.a.log.length
        const timeout = waitFor(s.a, 'room:phase-timeout', (p) => p.phase === 'czar', { timeoutMs: 5000 })
        const result = waitFor(s.a, 'room:phase-changed', (p) => p.phase === 'czar-result', { timeoutMs: 5000 })
        await ack(s.a, 'room:phase-set', { lobbyId: s.lobbyId, phase: 'czar', durationMs: 1000 })
        await timeout
        await result
        await sleep(100)
        const round = lastOf(s.a, 'board:round-updated').currentRound
        assert.equal(round.cardSelector.selectedCard.playerId, s.a.id)
        assert.equal(round.cardSelector.autoPicked, true)
        assert.equal(eventsOf(s.a, 'czar:rating-started', s.timeoutIdx).length, 0, 'no rating after an auto-pick')
    })

    await t.test('B1: czar timeout awards the winner and flags autoPicked', async () => {
        const state = await ack(s.a, 'room:state', { lobbyId: s.lobbyId })
        const points = Object.fromEntries(state.players.map((p) => [p.id, p.points]))
        assert.equal(points[s.a.id], 8)
        assert.equal(points[s.b.id], 5)
        assert.equal(state.currentRound.cardSelector.autoPicked, true)
    })

    await t.test('11. results', async () => {
        const results = waitFor(s.a, 'room:phase-changed', (p) => p.phase === 'results')
        const res = await ack(s.b, 'round:next', { lobbyId: s.lobbyId })
        assert.deepEqual(res, { ok: true, phase: 'results' })
        await results
    })

    await t.test('12. back to lobby (host only) resets the game', async () => {
        const denied = await ack(s.b, 'room:phase-set', { lobbyId: s.lobbyId, phase: 'lobby' })
        assert.equal(denied.error, 'not_host')
        const idx = s.b.log.length
        const lobby = waitFor(s.b, 'room:phase-changed', (p) => p.phase === 'lobby')
        await ack(s.a, 'room:phase-set', { lobbyId: s.lobbyId, phase: 'lobby' })
        await lobby
        await sleep(150)
        assert.deepEqual(eventsOf(s.b, 'packs:updated', idx).at(-1).packs, [])
        assert.equal(eventsOf(s.b, 'board:round-updated', idx).at(-1).currentRound, null)
        assert.equal(handOf(s.b).length, 0)
        const players = eventsOf(s.b, 'room:players-changed', idx).at(-1).players
        assert.ok(players.every((p) => p.points === 0 && p.ready === false))
    })

    await t.test('13. leave', async () => {
        const left = waitFor(s.a, 'room:player-left')
        const res = await ack(s.b, 'room:leave', { lobbyId: s.lobbyId })
        assert.equal(res.ok, true)
        assert.equal((await left).id, s.b.id)
        const state = await ack(s.a, 'room:state', { lobbyId: s.lobbyId })
        assert.equal(state.players.length, 1)
    })

    await t.test('14. bots can be spawned (dev)', async () => {
        const res = await ack(s.a, 'dev:spawn-bot', { lobbyId: s.lobbyId })
        assert.equal(res.ok, true)
        assert.equal(res.player.isBot, true)
        const left = await ack(s.a, 'room:leave', { lobbyId: s.lobbyId })
        assert.equal(left.ok, true)
    })

    await t.test('B7: a bot-only lobby is closed when the last human leaves', async () => {
        s.c = await client(server.url)
        const res = await ack(s.c, 'room:state', { lobbyId: s.lobbyId })
        assert.equal(res.error, 'not_found')
    })

    await t.test('15. server process is still alive', () => {
        assert.ok(server.isAlive(), server.stderr)
    })
})

test('bots: two consecutive games complete', { skip: !process.env.SLOW && 'set SLOW=1 to run' }, async (t) => {
    const server = await startServer()
    const a = await client(server.url)
    t.after(async () => {
        a.close()
        await server.stop()
    })
    const { lobbyId } = await ack(a, 'room:create', { hostName: 'A', language: 'en' })
    await ack(a, 'room:settings-update', { lobbyId, settings: { roundCount: 1, czarRatingEnabled: false, selectionLockTimeMs: 2000 } })
    await ack(a, 'dev:spawn-bot', { lobbyId })

    const quietly = (fn) => (payload) => fn(payload).catch(() => {})
    a.on('board:round-started', quietly(async ({ currentRound }) => {
        if (currentRound.cardSelector.player === a.id) return
        await sleep(200)
        await ack(a, 'player:card-selected', { lobbyId, cards: [handOf(a)[0]] })
    }))
    a.on('board:round-updated', quietly(async ({ currentRound }) => {
        if (currentRound?.cardSelector?.player !== a.id || !currentRound.playerSelectedCards?.length) return
        if (currentRound.cardSelector.selectedCard?.playerId) return
        const state = await ack(a, 'room:state', { lobbyId })
        if (state.phase !== 'czar') return
        const res = await ack(a, 'czar:card-selected', { lobbyId, entry: { playerId: currentRound.playerSelectedCards[0].playerId } })
        if (res.ok) await ack(a, 'round:next', { lobbyId })
    }))

    for (let gameNo = 1; gameNo <= 2; gameNo++) {
        await ack(a, 'packs:update', { lobbyId, packs: ['test_pack'] })
        await sleep(600)
        const results = waitFor(a, 'room:phase-changed', (p) => p.phase === 'results', { timeoutMs: 45000 })
        assert.ok(!(await ack(a, 'room:phase-set', { lobbyId, phase: 'starting' })).error)
        await ack(a, 'player:ready', { lobbyId, ready: true })
        await results
        await ack(a, 'room:phase-set', { lobbyId, phase: 'lobby' })
    }
})
