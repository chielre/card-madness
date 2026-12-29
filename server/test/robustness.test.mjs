import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
    startServer, client, ack, waitFor, eventsOf, lastOf, handOf, closeAll, sleep, deepSome, startTwoPlayerGame,
} from './helpers.mjs'

const CLIENT_EVENTS = [
    'session:hello', 'room:create', 'room:join', 'room:state', 'room:exists', 'room:list', 'room:leave', 'room:kick', 'room:settings-update',
    'room:phase-set', 'packs:update', 'player:ready', 'player:language', 'player:card-selected',
    'player:card-unselected', 'player:card-swap', 'player:card-lock-boost', 'czar:cursor-update',
    'czar:card-selected', 'czar:rating-vote', 'round:next', 'dev:spawn-bot',
]

test('S1: malformed payloads never crash the server', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const s = await client(server.url)
    const { lobbyId } = await ack(s, 'room:create', { hostName: 'X', language: 'en' })
    for (const event of CLIENT_EVENTS) {
        s.emit(event)
        s.emit(event, null)
        s.emit(event, 42)
        s.emit(event, 'str')
        s.emit(event, { lobbyId: {} })
        s.emit(event, { lobbyId }, 123)
        s.emit(event, { lobbyId, cards: 'x', card: 5, entry: null, settings: 7, packs: 'x', x: 'a', vote: {} })
    }
    await sleep(500)
    assert.ok(server.isAlive(), `server died: ${server.stderr}`)
    const s2 = await client(server.url)
    const res = await ack(s2, 'room:create', { hostName: 'Y', language: 'en' })
    assert.match(res.lobbyId, /^\d{5}$/)
    closeAll(s, s2)
})

test('S2: wrong payload types are rejected with invalid_payload', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const s = await client(server.url)
    assert.equal((await ack(s, 'room:create', { hostName: 42 })).error, 'invalid_payload')
    assert.equal((await ack(s, 'room:create', { hostName: 'x'.repeat(26) })).error, 'name_too_long')
    const { lobbyId } = await ack(s, 'room:create', { hostName: 'A', language: 'en' })
    assert.equal((await ack(s, 'room:join', { lobbyId: 12345, name: 'B' })).error, 'invalid_payload')
    assert.equal((await ack(s, 'player:ready', { lobbyId: { a: 1 }, ready: true })).error, 'invalid_payload')
    assert.equal((await ack(s, 'packs:update', { lobbyId, packs: [1, 2] })).error, 'invalid_payload')
    assert.equal((await ack(s, 'packs:update', { lobbyId, packs: ['nope'] })).error, 'invalid_payload')
    assert.equal((await ack(s, 'room:phase-set', { lobbyId, phase: 'starting', durationMs: -5 })).error, 'invalid_payload')
    closeAll(s)
})

test('authorization', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const a = await client(server.url)
    const b = await client(server.url)
    const outsider = await client(server.url)
    t.after(() => closeAll(a, b, outsider))
    const { lobbyId } = await ack(a, 'room:create', { hostName: 'A', language: 'en' })
    await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en' })

    await t.test('non-host kick / phase-set / settings → not_host', async () => {
        assert.equal((await ack(b, 'room:kick', { lobbyId, playerId: a.id })).error, 'not_host')
        assert.equal((await ack(b, 'room:phase-set', { lobbyId, phase: 'starting' })).error, 'not_host')
        assert.equal((await ack(b, 'room:settings-update', { lobbyId, settings: {} })).error, 'not_host')
    })

    await t.test('S5: non-host packs:update is rejected', async () => {
        const res = await ack(b, 'packs:update', { lobbyId, packs: ['test_pack'] })
        assert.equal(res.error, 'not_host')
        const state = await ack(a, 'room:state', { lobbyId })
        assert.deepEqual(state.selectedPacks, [])
    })

    await t.test('S4: outsiders cannot read room:state', async () => {
        const res = await ack(outsider, 'room:state', { lobbyId })
        assert.equal(res.players, undefined)
        assert.ok(res.error)
    })

    await t.test('S4: room:exists answers outsiders without leaking state', async () => {
        const res = await ack(outsider, 'room:exists', { lobbyId })
        assert.equal(res.ok, true)
        assert.equal(res.phase, 'lobby')
        assert.equal(res.joinable, true)
        assert.equal(res.players, undefined)
        assert.equal((await ack(outsider, 'room:exists', { lobbyId: '00000' })).error, 'not_found')
    })
})

test('in-game checks (2 players)', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const { a, b, lobbyId } = await startTwoPlayerGame(server.url)
    t.after(() => closeAll(a, b))

    await t.test('S3: during board A never sees B\'s hand or played cards', async () => {
        const handB = handOf(b)
        await ack(b, 'player:card-selected', { lobbyId, cards: [handB[0]] })
        await sleep(150)
        const bKeys = new Set(handB.map((c) => `${c.pack}:${c.card_id}`))
        const leaked = a.log.some((e) => deepSome(e.payload, (o) => o.pack && Number.isInteger(o.card_id) && bKeys.has(`${o.pack}:${o.card_id}`), ['blackCard']))
        assert.equal(leaked, false)
        const state = await ack(a, 'room:state', { lobbyId })
        assert.equal(state.players.find((p) => p.id === b.id).white_cards, undefined)
        assert.equal(state.players.find((p) => p.id === b.id).handSize, 5)
        assert.equal(state.myCards.length, 5)
        assert.deepEqual(state.hand, state.myCards)
        const entry = state.currentRound.playerSelectedCards.find((e) => e.playerId === b.id)
        assert.equal(entry.cards, undefined)
        assert.equal(entry.cardCount, 1)
        const own = (await ack(b, 'room:state', { lobbyId })).currentRound.playerSelectedCards.find((e) => e.playerId === b.id)
        assert.equal(own.cards.length, 1)
    })

    await t.test('S5: player:ready during board → invalid_phase, timers untouched', async () => {
        const before = await ack(a, 'room:state', { lobbyId })
        const res = await ack(b, 'player:ready', { lobbyId, ready: false })
        assert.equal(res.error, 'invalid_phase')
        const after = await ack(a, 'room:state', { lobbyId })
        assert.equal(after.roundTimerExpiresAt, before.roundTimerExpiresAt)
    })

    await t.test('S11/B6: invalid phase-set during board keeps the round timer', async () => {
        const res = await ack(a, 'room:phase-set', { lobbyId, phase: 'intro' })
        assert.equal(res.error, 'invalid_transition')
        const state = await ack(a, 'room:state', { lobbyId })
        assert.ok(state.roundTimerExpiresAt > Date.now())
    })

    await t.test('S12/B10: a double join does not duplicate the player', async () => {
        await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en' })
        const state = await ack(a, 'room:state', { lobbyId })
        assert.equal(state.players.filter((p) => p.id === b.id).length, 1)
    })

})

test('B3: a ready toggle during czar does not stall the czar timer', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const { a, b, lobbyId } = await startTwoPlayerGame(server.url)
    t.after(() => closeAll(a, b))
    const result = waitFor(a, 'room:phase-changed', (p) => p.phase === 'czar-result', { timeoutMs: 4000 })
    await ack(a, 'room:phase-set', { lobbyId, phase: 'czar', durationMs: 1500 })
    await ack(b, 'player:ready', { lobbyId, ready: false })
    await ack(b, 'player:ready', { lobbyId, ready: true })
    await result
})

test('czar / players leaving (4 players)', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const a = await client(server.url)
    const b = await client(server.url)
    const c = await client(server.url)
    const d = await client(server.url)
    t.after(() => closeAll(a, b, c, d))
    const { lobbyId } = await ack(a, 'room:create', { hostName: 'A', language: 'en' })
    await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en' })
    await ack(c, 'room:join', { lobbyId, name: 'C', language: 'en' })
    await ack(d, 'room:join', { lobbyId, name: 'D', language: 'en' })
    await ack(a, 'room:settings-update', { lobbyId, settings: { roundCount: 2, czarRatingEnabled: false } })
    a.emit('packs:update', { lobbyId, packs: ['test_pack'] })
    await waitFor(b, 'packs:updated')
    await ack(a, 'room:phase-set', { lobbyId, phase: 'starting' })
    const started = waitFor(b, 'board:round-started')
    for (const s of [a, b, c, d]) await ack(s, 'player:ready', { lobbyId, ready: true })
    await started

    await t.test('B9: a departed player\'s set is removed from the czar pool', async () => {
        await ack(c, 'player:card-selected', { lobbyId, cards: [handOf(c)[0]] })
        await ack(b, 'player:card-selected', { lobbyId, cards: [handOf(b)[0]] })
        c.close()
        await sleep(200)
        const czar = waitFor(a, 'room:phase-changed', (p) => p.phase === 'czar')
        await ack(a, 'room:phase-set', { lobbyId, phase: 'czar', durationMs: 60000 })
        await czar
        await sleep(100)
        const ids = lastOf(a, 'board:round-updated').currentRound.playerSelectedCards.map((e) => e.playerId)
        assert.ok(ids.includes(b.id))
        assert.ok(!ids.includes(c.id))
    })

    await t.test('S12: czar cursor updates are rate limited', async () => {
        const idx = b.log.length
        for (let i = 0; i < 200; i++) a.emit('czar:cursor-update', { lobbyId, x: 0.5, y: 0.5, visible: true })
        await sleep(500)
        const received = eventsOf(b, 'czar:cursor-update', idx).length
        assert.ok(received > 0 && received < 200, `received ${received}`)
    })

    await t.test('B4: the next turn starts when the czar leaves during czar-result', async () => {
        const result = waitFor(b, 'room:phase-changed', (p) => p.phase === 'czar-result')
        await ack(a, 'czar:card-selected', { lobbyId, entry: { playerId: b.id } })
        await result
        const next = waitFor(b, 'board:round-started', () => true, { timeoutMs: 3000 })
        a.close()
        const st = await next
        assert.equal(st.currentRound.cardSelector.player, b.id)
    })
})

test('the czar leaving during board: the turn ends with an auto-pick', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const { a, b, lobbyId } = await startTwoPlayerGame(server.url)
    const c = await client(server.url)
    t.after(() => closeAll(a, b, c))
    await ack(c, 'room:join', { lobbyId, name: 'C', language: 'en' })
    await ack(b, 'player:card-selected', { lobbyId, cards: [handOf(b)[0]] })
    const result = waitFor(b, 'room:phase-changed', (p) => p.phase === 'czar-result', { timeoutMs: 4000 })
    a.close()
    await sleep(200)
    await ack(b, 'player:card-lock-boost', { lobbyId, playerId: b.id })
    await sleep(150)
    await ack(b, 'player:card-lock-boost', { lobbyId, playerId: b.id })
    await result
    const state = await ack(b, 'room:state', { lobbyId })
    assert.equal(state.host, b.id)
    assert.equal(state.currentRound.cardSelector.autoPicked, true)
    assert.equal(state.players.find((p) => p.id === b.id).points, 5)
})

const expectBackInLobby = async (a, lobbyId) => {
    const state = await ack(a, 'room:state', { lobbyId })
    assert.equal(state.phase, 'lobby')
    assert.equal(state.players.length, 1)
    assert.equal(state.phaseTimerExpiresAt, 0)
    assert.equal(state.roundTimerExpiresAt, 0)
    assert.equal(state.currentRound, null)
    assert.equal(state.currentRoundNumber, 0)
    assert.deepEqual(state.selectedPacks, [])
    assert.deepEqual(state.myCards, [])
    const me = state.players[0]
    assert.equal(me.points, 0)
    assert.equal(me.ready, false)
    assert.equal(handOf(a).length, 0)
}

for (const phase of ['board', 'czar', 'czar-result']) {
    test(`< 2 players during ${phase} → back to the lobby`, async (t) => {
        const server = await startServer()
        t.after(() => server.stop())
        const { a, b, lobbyId } = await startTwoPlayerGame(server.url)
        t.after(() => closeAll(a, b))
        if (phase !== 'board') {
            await ack(b, 'player:card-selected', { lobbyId, cards: [handOf(b)[0]] })
            const czar = waitFor(a, 'room:phase-changed', (p) => p.phase === 'czar')
            await ack(a, 'room:phase-set', { lobbyId, phase: 'czar', durationMs: 60000 })
            await czar
        }
        if (phase === 'czar-result') {
            const result = waitFor(a, 'room:phase-changed', (p) => p.phase === 'czar-result')
            await ack(a, 'czar:card-selected', { lobbyId, entry: { playerId: b.id } })
            await result
        }
        const lobby = waitFor(a, 'room:phase-changed', (p) => p.phase === 'lobby')
        b.close()
        await lobby
        await sleep(150)
        await expectBackInLobby(a, lobbyId)
        const c = await client(server.url)
        t.after(() => closeAll(c))
        await ack(c, 'room:join', { lobbyId, name: 'C', language: 'en' })
        assert.ok(!(await ack(a, 'room:phase-set', { lobbyId, phase: 'starting' })).error)
    })
}

test('< 2 players during starting → back to the lobby', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const a = await client(server.url)
    const b = await client(server.url)
    t.after(() => closeAll(a, b))
    const { lobbyId } = await ack(a, 'room:create', { hostName: 'A', language: 'en' })
    await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en' })
    await ack(a, 'room:phase-set', { lobbyId, phase: 'starting' })
    await ack(a, 'player:ready', { lobbyId, ready: true })
    const lobby = waitFor(a, 'room:phase-changed', (p) => p.phase === 'lobby')
    await ack(b, 'room:leave', { lobbyId })
    await lobby
    const state = await ack(a, 'room:state', { lobbyId })
    assert.equal(state.phase, 'lobby')
    assert.equal(state.phaseTimerExpiresAt, 0)
    assert.equal(state.players[0].ready, false)
})

test('a human + a bot are 2 players: the game continues', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const { a, b, lobbyId } = await startTwoPlayerGame(server.url)
    t.after(() => closeAll(a, b))
    assert.equal((await ack(a, 'dev:spawn-bot', { lobbyId })).ok, true)
    b.close()
    await sleep(300)
    const state = await ack(a, 'room:state', { lobbyId })
    assert.equal(state.phase, 'board')
    assert.equal(state.players.length, 2)
})

test('B5: a start without playable packs returns to the lobby', async (t) => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-empty-packs-'))
    const server = await startServer({ env: { PACKS_DIR: empty } })
    t.after(async () => {
        await server.stop()
        fs.rmSync(empty, { recursive: true, force: true })
    })
    const a = await client(server.url)
    const b = await client(server.url)
    t.after(() => closeAll(a, b))
    const { lobbyId } = await ack(a, 'room:create', { hostName: 'A', language: 'en' })
    await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en' })
    await ack(a, 'room:phase-set', { lobbyId, phase: 'starting' })
    const failed = waitFor(b, 'room:start-failed', () => true, { timeoutMs: 3000 })
    const lobby = waitFor(b, 'room:phase-changed', (p) => p.phase === 'lobby', { timeoutMs: 3000 })
    await ack(a, 'player:ready', { lobbyId, ready: true })
    await ack(b, 'player:ready', { lobbyId, ready: true })
    assert.ok((await failed).error)
    await lobby
})

test('caps', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const s = await client(server.url)
    t.after(() => closeAll(s))

    await t.test('S12: one socket cannot hoard lobbies', async () => {
        const ids = []
        for (let i = 0; i < 40; i++) {
            const res = await ack(s, 'room:create', { hostName: 'A', language: 'en' })
            if (res.lobbyId) ids.push(res.lobbyId)
        }
        let alive = 0
        for (const lobbyId of ids) {
            const res = await ack(s, 'room:state', { lobbyId })
            if (!res.error) alive += 1
        }
        assert.ok(alive <= 1, `${alive} lobbies alive`)
    })
})

test('CORS', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())

    await t.test('localhost dev origin may connect', async () => {
        const s = await client(server.url, { extraHeaders: { origin: 'http://localhost:5173' } })
        s.close()
    })

    await t.test('S6: a foreign origin is refused', async () => {
        await assert.rejects(client(server.url, { extraHeaders: { origin: 'http://evil.test' } }))
    })

    await t.test('S6: prefix look-alikes are refused', async () => {
        await assert.rejects(client(server.url, { extraHeaders: { origin: 'http://localhost.evil.test' } }))
        await assert.rejects(client(server.url, { extraHeaders: { origin: 'http://localhost:5173.evil.test' } }))
    })
})

test('CORS in production', async (t) => {
    await t.test('without SERVER_WS_ORIGINS browsers are refused, non-browser clients are not', async () => {
        const server = await startServer({ env: { STAGE: 'production' } })
        t.after(() => server.stop())
        await assert.rejects(client(server.url, { extraHeaders: { origin: 'http://localhost:5173' } }))
        const s = await client(server.url)
        s.close()
    })

    await t.test('an exact origin and a port wildcard from SERVER_WS_ORIGINS', async () => {
        const server = await startServer({ env: { STAGE: 'production', SERVER_WS_ORIGINS: 'https://game.example, http://localhost:*' } })
        t.after(() => server.stop())
        ;(await client(server.url, { extraHeaders: { origin: 'https://game.example' } })).close()
        ;(await client(server.url, { extraHeaders: { origin: 'http://localhost:4000' } })).close()
        await assert.rejects(client(server.url, { extraHeaders: { origin: 'https://game.example.evil' } }))
    })

    await t.test('dev-only events are refused', async () => {
        const server = await startServer({ env: { STAGE: 'production' } })
        t.after(() => server.stop())
        const s = await client(server.url)
        const { lobbyId } = await ack(s, 'room:create', { hostName: 'A' })
        assert.equal((await ack(s, 'dev:spawn-bot', { lobbyId })).error, 'not_allowed')
        s.close()
    })
})
