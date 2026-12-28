import { test } from 'node:test'
import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import { startServer, client, ack, waitFor, closeAll, sleep } from './helpers.mjs'

const ADMIN_TOKEN = 'test-admin-token-0123456789'

const adminClient = (url, token) => new Promise((resolve, reject) => {
    const s = io(`${url}/admin`, { transports: ['websocket'], reconnection: false, forceNew: true, auth: { token } })
    s.on('connect', () => resolve(s))
    s.on('connect_error', (err) => { s.close(); reject(err) })
})

test('lobby visibility, password and max players', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const host = await client(server.url)
    const others = await Promise.all([1, 2, 3].map(() => client(server.url)))
    t.after(() => closeAll(host, ...others))
    const [b, c, d] = others

    const created = await ack(host, 'room:create', { hostName: 'A', language: 'en' })
    const { lobbyId } = created
    assert.equal(created.settings.visibility, 'private')

    await t.test('private lobbies are not listed but joinable by code', async () => {
        assert.deepEqual((await ack(b, 'room:list', {})).lobbies, [])
        const joined = await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en' })
        assert.equal(joined.lobbyId, lobbyId)
        await ack(b, 'room:leave', { lobbyId })
    })

    await t.test('a password lobby needs a password set by the host', async () => {
        const res = await ack(host, 'room:settings-update', { lobbyId, settings: { visibility: 'password' } })
        assert.equal(res.error, 'password_required')
        const ok = await ack(host, 'room:settings-update', { lobbyId, settings: { visibility: 'password' }, password: 'hunter2' })
        assert.equal(ok.settings.visibility, 'password')
        assert.ok(!JSON.stringify(ok).includes('hunter2'))
        assert.equal(ok.settings.password, undefined)
        assert.equal(ok.settings.passwordHash, undefined)
    })

    await t.test('room:exists tells outsiders a password is required', async () => {
        const res = await ack(c, 'room:exists', { lobbyId })
        assert.equal(res.passwordRequired, true)
        assert.equal(res.maxPlayers, 10)
    })

    await t.test('joining a password lobby checks the password', async () => {
        assert.equal((await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en' })).error, 'password_required')
        assert.equal((await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en', password: 'wrong' })).error, 'wrong_password')
        const res = await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en', password: 'hunter2' })
        assert.equal(res.lobbyId, lobbyId)
        assert.ok(!JSON.stringify(res).includes('hunter2'))
    })

    await t.test('password and public lobbies are listed without names', async () => {
        const { lobbies } = await ack(d, 'room:list', {})
        assert.equal(lobbies.length, 1)
        assert.deepEqual(lobbies[0], {
            lobbyId, visibility: 'password', phase: 'lobby', started: false, joinable: true,
            playerCount: 2, maxPlayers: 10, packs: [], language: 'en',
        })
        assert.ok(!JSON.stringify(lobbies).includes('"A"'))
    })

    await t.test('switching to public drops the password', async () => {
        await ack(host, 'room:settings-update', { lobbyId, settings: { visibility: 'public', maxPlayers: 3 } })
        const res = await ack(c, 'room:join', { lobbyId, name: 'C', language: 'en' })
        assert.equal(res.lobbyId, lobbyId)
        assert.equal((await ack(d, 'room:list', {})).lobbies[0].visibility, 'public')
    })

    await t.test('max players is enforced on join', async () => {
        assert.equal((await ack(d, 'room:join', { lobbyId, name: 'D', language: 'en' })).error, 'lobby_full')
        const { lobbies } = await ack(d, 'room:list', {})
        assert.equal(lobbies[0].joinable, false)
        assert.equal(lobbies[0].playerCount, 3)
    })

    await t.test('wrong password guesses are rate limited', async () => {
        const e = await client(server.url)
        t.after(() => closeAll(e))
        await ack(host, 'room:settings-update', { lobbyId, settings: { visibility: 'password', maxPlayers: 15 }, password: 'pw' })
        const errors = []
        for (let i = 0; i < 8; i++) errors.push((await ack(e, 'room:join', { lobbyId, name: 'E', password: `x${i}` })).error)
        assert.ok(errors.includes('rate_limited'), errors.join(','))
    })
})

test('room:create can set a password lobby at once', async (t) => {
    const server = await startServer()
    t.after(() => server.stop())
    const a = await client(server.url)
    const b = await client(server.url)
    t.after(() => closeAll(a, b))
    const res = await ack(a, 'room:create', { hostName: 'A', settings: { visibility: 'password' }, password: 'pw' })
    assert.equal(res.settings.visibility, 'password')
    assert.equal((await ack(b, 'room:join', { lobbyId: res.lobbyId, name: 'B', password: 'pw' })).lobbyId, res.lobbyId)
})

test('admin namespace', async (t) => {
    await t.test('disabled without ADMIN_TOKEN', async () => {
        const server = await startServer({ env: { ADMIN_TOKEN: '' } })
        t.after(() => server.stop())
        await assert.rejects(adminClient(server.url, ''), /unauthorized/)
        await assert.rejects(adminClient(server.url, ADMIN_TOKEN), /unauthorized/)
    })

    await t.test('disabled with a too short ADMIN_TOKEN', async () => {
        const server = await startServer({ env: { ADMIN_TOKEN: 'short' } })
        t.after(() => server.stop())
        await assert.rejects(adminClient(server.url, 'short'), /unauthorized/)
    })

    const server = await startServer({ env: { ADMIN_TOKEN } })
    t.after(() => server.stop())

    await t.test('a wrong or missing token is refused with the same error', async () => {
        await assert.rejects(adminClient(server.url, 'nope'), /unauthorized/)
        await assert.rejects(adminClient(server.url, undefined), /unauthorized/)
        await assert.rejects(adminClient(server.url, `${ADMIN_TOKEN}x`), /unauthorized/)
    })

    const admin = await adminClient(server.url, ADMIN_TOKEN)
    const a = await client(server.url)
    const b = await client(server.url)
    t.after(() => closeAll(admin, a, b))
    const { lobbyId } = await ack(a, 'room:create', { hostName: 'A', language: 'en' })
    await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en' })

    await t.test('player sockets cannot use admin events', async () => {
        const res = await Promise.race([ack(a, 'admin:overview', {}, 500).catch(() => 'timeout'), sleep(600).then(() => 'timeout')])
        assert.equal(res, 'timeout')
    })

    await t.test('overview lists lobbies, sockets and stats', async () => {
        const res = await ack(admin, 'admin:overview', {})
        const lobby = res.lobbies.find((l) => l.lobbyId === lobbyId)
        assert.deepEqual(lobby.players.map((p) => p.name), ['A', 'B'])
        assert.equal(lobby.host, a.id)
        assert.equal(lobby.visibility, 'private')
        assert.ok(lobby.createdAt > 0)
        const sock = res.sockets.find((s) => s.id === a.id)
        assert.deepEqual(sock.lobbies, [lobbyId])
        assert.equal(sock.transport, 'websocket')
        assert.ok(!res.sockets.some((s) => s.id === admin.id))
        assert.ok(res.stats.memory.heapUsed > 0)
        assert.equal(res.stats.lobbyCount, 1)
        assert.equal(typeof res.stats.gcAvailable, 'boolean')
    })

    await t.test('kick a player', async () => {
        const kicked = waitFor(b, 'room:kicked')
        assert.deepEqual(await ack(admin, 'admin:player-kick', { lobbyId, playerId: b.id }), { ok: true })
        assert.equal((await kicked).lobbyId, lobbyId)
        assert.equal((await ack(admin, 'admin:player-kick', { lobbyId, playerId: b.id })).error, 'player_not_found')
    })

    await t.test('create an empty public lobby; the first joiner becomes host', async () => {
        const res = await ack(admin, 'admin:lobby-create', { settings: { visibility: 'public', maxPlayers: 4 } })
        assert.equal(res.ok, true)
        assert.equal(res.lobby.players.length, 0)
        const listed = (await ack(b, 'room:list', {})).lobbies.find((l) => l.lobbyId === res.lobby.lobbyId)
        assert.equal(listed.maxPlayers, 4)
        const joined = await ack(b, 'room:join', { lobbyId: res.lobby.lobbyId, name: 'B' })
        assert.equal(joined.host, b.id)
    })

    await t.test('close a lobby: players are told and removed', async () => {
        const closed = waitFor(a, 'room:closed')
        assert.deepEqual(await ack(admin, 'admin:lobby-close', { lobbyId }), { ok: true })
        assert.equal((await closed).lobbyId, lobbyId)
        assert.equal((await ack(a, 'room:exists', { lobbyId })).error, 'not_found')
        const overview = await ack(admin, 'admin:overview', {})
        assert.deepEqual(overview.sockets.find((s) => s.id === a.id).lobbies, [])
    })

    await t.test('cache clear and gc', async () => {
        assert.deepEqual(await ack(admin, 'admin:cache-clear', {}), { ok: true })
        assert.equal((await ack(admin, 'admin:gc', {})).error, 'gc_unavailable')
    })

    await t.test('restart exits with the restart code', async () => {
        const res = await ack(admin, 'admin:restart', {})
        assert.deepEqual(res, { ok: true, exitCode: 75 })
        const { code } = await server.exited
        assert.equal(code, 75)
    })
})
