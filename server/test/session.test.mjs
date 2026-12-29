import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ack, client, closeAll, handOf, sleep, startServer, waitFor } from './helpers.mjs'
import { hashText, packVersion } from '../dist/utils/packVersions.js'

const token = (name) => name.padEnd(40, '-')
const player = (url, name, opts = {}) => client(url, { auth: { token: token(name), ...(opts.device ? { device: token(opts.device) } : {}) }, ...opts })
const hello = (s) => ack(s, 'session:hello', {})

const startGame = async (url) => {
    const a = await player(url, 'a')
    const b = await player(url, 'b')
    const { lobbyId } = await ack(a, 'room:create', { hostName: 'A', language: 'en' })
    await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en' })
    await ack(a, 'packs:update', { lobbyId, packs: ['test_pack'] })
    await ack(a, 'room:phase-set', { lobbyId, phase: 'starting' })
    const board = Promise.all([waitFor(a, 'board:round-started'), waitFor(b, 'board:round-started')])
    await ack(a, 'player:ready', { lobbyId, ready: true })
    await ack(b, 'player:ready', { lobbyId, ready: true })
    const [round] = await board
    const { playerId: idA } = await hello(a)
    const { playerId: idB } = await hello(b)
    const czarIsA = round.currentRound.cardSelector.player === idA
    return { a, b, lobbyId, idA, idB, turn: czarIsA ? b : a, turnName: czarIsA ? 'b' : 'a', turnId: czarIsA ? idB : idA }
}

test('a reconnecting player keeps hand, points and seat', async (t) => {
    const server = await startServer({ env: { DISCONNECT_GRACE_MS: '700' } })
    t.after(() => server.stop())
    const { a, b, lobbyId, turn, turnName, turnId } = await startGame(server.url)
    const other = turn === a ? b : a
    const hand = handOf(turn)

    turn.close()
    await sleep(150)
    assert.equal((await ack(other, 'room:state', { lobbyId })).players.length, 2)

    const back = await player(server.url, turnName)
    t.after(() => closeAll(other, back))
    const session = await hello(back)
    assert.equal(session.playerId, turnId)
    assert.equal(session.lobbyId, lobbyId)
    assert.ok(Math.abs(session.serverTime - Date.now()) < 1000)
    const state = await ack(back, 'room:state', { lobbyId })
    assert.deepEqual(state.myCards, hand)
    assert.equal(state.phase, 'board')

    await sleep(800)
    assert.equal((await ack(back, 'room:state', { lobbyId })).players.length, 2)
    const seen = waitFor(other, 'board:player-card-selected')
    assert.deepEqual(await ack(back, 'player:card-selected', { lobbyId, cards: [hand[0]] }), { ok: true })
    assert.equal((await seen).playerId, turnId)
    assert.ok(back.log.some((e) => e.event === 'board:player-card-selected'), 'rejoined the lobby room')
})

test('a player who stays away is removed after the grace period', async (t) => {
    const server = await startServer({ env: { DISCONNECT_GRACE_MS: '300' } })
    t.after(() => server.stop())
    const a = await player(server.url, 'a')
    const b = await player(server.url, 'b')
    t.after(() => closeAll(a))
    const { lobbyId } = await ack(a, 'room:create', { hostName: 'A' })
    await ack(b, 'room:join', { lobbyId, name: 'B' })
    const left = waitFor(a, 'room:player-left', () => true, { timeoutMs: 2000 })
    b.close()
    assert.equal((await left).players.length, 1)
})

test('a second connection with the same session replaces the first', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const first = await player(server.url, 'a')
    const { lobbyId } = await ack(first, 'room:create', { hostName: 'A' })
    const second = await player(server.url, 'a')
    t.after(() => closeAll(second))
    await sleep(100)
    assert.equal(first.connected, false)
    assert.equal((await ack(second, 'room:state', { lobbyId })).lobbyId, lobbyId)
})

test('a kicked player cannot rejoin, also not from a new tab', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const a = await player(server.url, 'a')
    const b = await player(server.url, 'b', { device: 'laptop' })
    const { lobbyId } = await ack(a, 'room:create', { hostName: 'A' })
    const joined = await ack(b, 'room:join', { lobbyId, name: 'B' })
    assert.ok(!JSON.stringify(joined).includes('deviceId') && !JSON.stringify(joined).includes('banned'))
    const kicked = waitFor(b, 'room:kicked')
    await ack(a, 'room:kick', { lobbyId, playerId: (await hello(b)).playerId })
    await kicked
    assert.equal((await ack(b, 'room:join', { lobbyId, name: 'B' })).error, 'kicked')
    const newTab = await player(server.url, 'b2', { device: 'laptop' })
    const c = await player(server.url, 'c', { device: 'phone' })
    t.after(() => closeAll(a, b, newTab, c))
    assert.equal((await ack(newTab, 'room:join', { lobbyId, name: 'B' })).error, 'kicked')
    assert.equal((await ack(c, 'room:join', { lobbyId, name: 'C' })).lobbyId, lobbyId)
})

test('guessing lobby codes is limited per IP, over several connections', async (t) => {
    const server = await startServer({ env: { TRUST_PROXY: '1' } })
    t.after(() => server.stop())
    const from = (ip) => client(server.url, { extraHeaders: { 'x-forwarded-for': `6.6.6.6, ${ip}` } })
    const host = await from('10.0.0.9')
    const { lobbyId } = await ack(host, 'room:create', { hostName: 'A' })
    const errors = []
    for (let i = 0; i < 3; i++) {
        const s = await from('10.0.0.1')
        for (let j = 0; j < 10; j++) errors.push((await ack(s, 'room:exists', { lobbyId: '00000' })).error)
        s.close()
    }
    assert.equal(errors.filter((e) => e === 'not_found').length, 20)
    assert.equal(errors.at(-1), 'rate_limited')
    const other = await from('10.0.0.2')
    t.after(() => closeAll(host, other))
    for (let i = 0; i < 30; i++) assert.equal((await ack(other, 'room:exists', { lobbyId })).ok, true)
})

test('a running game survives a hard restart', async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-state-'))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    const env = { STATE_FILE: path.join(dir, 'lobbies.json') }
    const before = await startServer({ env })
    const { a, b, lobbyId, turnName, turn, idA } = await startGame(before.url)
    const hand = handOf(turn)
    await ack(turn, 'player:card-selected', { lobbyId, cards: [hand[0]] })
    await sleep(2600)
    await before.stop()
    closeAll(a, b)

    const after = await startServer({ env })
    t.after(() => after.stop())
    const a2 = await player(after.url, 'a')
    const b2 = await player(after.url, 'b')
    t.after(() => closeAll(a2, b2))
    const back = turnName === 'a' ? a2 : b2
    const state = await ack(back, 'room:state', { lobbyId })
    assert.equal(state.host, idA)
    assert.deepEqual(state.myCards, hand)
    assert.ok(['board', 'czar'].includes(state.phase), state.phase)
    if (state.phase === 'board') {
        assert.ok(state.roundTimerExpiresAt > Date.now())
        await waitFor(back, 'room:phase-changed', (p) => p.phase === 'czar', { timeoutMs: 12_000 })
    }
    assert.ok((await ack(back, 'room:state', { lobbyId })).phaseTimerExpiresAt > Date.now())
})

test('an unreadable state file does not stop the server', async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-state-'))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    const file = path.join(dir, 'lobbies.json')
    fs.writeFileSync(file, '{oops')
    const server = await startServer({ env: { STATE_FILE: file } })
    t.after(() => server.stop())
    assert.ok(server.isAlive())
    assert.ok(fs.existsSync(`${file}.corrupt`))
})

test('pack versions: same hash as the client', () => {
    assert.equal(hashText('card madness'), '23zsvvx58x7')
    const version = packVersion({ nl: { black: ['a'], white: ['b'] }, en: { white: ['c'] } })
    assert.equal(packVersion({ en: { black: [], white: ['c'] }, nl: { white: ['b'], black: ['a'] } }), version)
})
