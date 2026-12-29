import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, client, ack, closeAll, sleep } from './helpers.mjs'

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

test('a connection that drops while the password is hashed leaves no lobby behind', async (t) => {
    const server = await startServer({ env: { DISCONNECT_GRACE_MS: '100' } })
    t.after(() => server.stop())
    const settings = { visibility: 'password' }
    for (let i = 0; i < 5; i++) {
        const s = await client(server.url, i % 2 ? { auth: { token: `tab-${i}`.padEnd(40, '-') } } : {})
        s.emit('room:create', { hostName: 'Ghost', settings, password: 'hunter2' })
        await sleep(5)
        s.close()
    }
    const host = await client(server.url)
    t.after(() => closeAll(host))
    const { lobbyId } = await ack(host, 'room:create', { hostName: 'A', settings, password: 'hunter2' })
    const guest = await client(server.url)
    guest.emit('room:join', { lobbyId, name: 'B', password: 'hunter2' })
    await sleep(5)
    guest.close()
    await sleep(1000)
    const { lobbies } = await ack(host, 'room:list', {})
    assert.deepEqual(lobbies.map((l) => [l.lobbyId, l.playerCount]), [[lobbyId, 1]])
})

test('guessing passwords is limited per IP, over several connections', async (t) => {
    const server = await startServer({ env: { TRUST_PROXY: '1' } })
    t.after(() => server.stop())
    const from = (ip) => client(server.url, { extraHeaders: { 'x-forwarded-for': ip } })
    const host = await from('10.0.0.9')
    const { lobbyId } = await ack(host, 'room:create', { hostName: 'A', settings: { visibility: 'password' }, password: 'hunter2' })
    const errors = []
    for (let i = 0; i < 6; i++) {
        const s = await from('10.0.0.1')
        assert.equal((await ack(s, 'room:join', { lobbyId, name: 'X' })).error, i < 5 ? 'password_required' : 'rate_limited')
        for (let j = 0; j < 4; j++) errors.push((await ack(s, 'room:join', { lobbyId, name: 'X', password: `guess${i}${j}` })).error)
        s.close()
    }
    assert.ok(errors.filter((e) => e === 'wrong_password').length <= 21)
    assert.equal(errors.at(-1), 'rate_limited')
    const guest = await from('10.0.0.2')
    t.after(() => closeAll(host, guest))
    assert.equal((await ack(guest, 'room:join', { lobbyId, name: 'B', password: 'hunter2' })).lobbyId, lobbyId)
})
