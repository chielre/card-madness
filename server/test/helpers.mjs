import { spawn } from 'node:child_process'
import net from 'node:net'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { io } from 'socket.io-client'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const SERVER_DIR = path.resolve(__dirname, '..')
export const FIXTURE_PACKS_DIR = path.join(__dirname, 'fixtures', 'packs')
export const FIXTURE_MULTI_PACKS_DIR = path.join(__dirname, 'fixtures', 'packs-multi')

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const freePort = () => new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
        const { port } = srv.address()
        srv.close(() => resolve(port))
    })
})

const tryConnect = (url, timeoutMs = 500) => new Promise((resolve) => {
    const s = io(url, { transports: ['websocket'], reconnection: false, forceNew: true, timeout: timeoutMs })
    const done = (ok) => { s.close(); resolve(ok) }
    s.on('connect', () => done(true))
    s.on('connect_error', () => done(false))
})

export const startServer = async ({ env = {} } = {}) => {
    const port = await freePort()
    const url = `http://127.0.0.1:${port}`
    const proc = spawn(process.execPath, ['dist/server.js'], {
        cwd: SERVER_DIR,
        env: {
            ...process.env,
            SERVER_WS_PORT: String(port),
            SERVER_WS_HOST: '127.0.0.1',
            STAGE: 'development',
            DEV_SKIP_INTRO: '1',
            PACKS_DIR: FIXTURE_PACKS_DIR,
            METRICS_ENABLED: '0',
            COMMUNITY_PACKS_UPDATE_ON_SERVER_START: '0',
            SERVER_WS_ORIGINS: '',
            STATE_FILE: 'off',
            ...env,
        },
        stdio: ['ignore', 'ignore', 'pipe'],
    })
    let stderr = ''
    proc.stderr.on('data', (chunk) => { stderr += chunk })
    const exited = new Promise((resolve) => proc.on('exit', (code, signal) => resolve({ code, signal })))

    const deadline = Date.now() + 5000
    while (Date.now() < deadline) {
        if (proc.exitCode !== null) break
        if (await tryConnect(url)) break
        await sleep(100)
    }
    if (proc.exitCode !== null) throw new Error(`server exited during startup: ${stderr}`)

    return {
        url,
        port,
        proc,
        exited,
        get stderr() { return stderr },
        isAlive: () => proc.exitCode === null && proc.signalCode === null,
        stop: async () => {
            if (proc.exitCode === null && proc.signalCode === null) {
                proc.kill()
                await exited
            }
        },
    }
}

export const client = (url, opts = {}) => new Promise((resolve, reject) => {
    const s = io(url, { transports: ['websocket'], reconnection: false, forceNew: true, ...opts })
    s.log = []
    s.onAny((event, ...args) => s.log.push({ event, payload: args[0], at: Date.now() }))
    s.on('connect', () => resolve(s))
    s.on('connect_error', (err) => reject(err))
})

export const ack = (s, event, payload, timeoutMs = 3000) => s.timeout(timeoutMs).emitWithAck(event, payload)

export const waitFor = (s, event, pred = () => true, { timeoutMs = 5000, since = null } = {}) =>
    new Promise((resolve, reject) => {
        if (since !== null) {
            const hit = s.log.slice(since).find((e) => e.event === event && pred(e.payload))
            if (hit) return resolve(hit.payload)
        }
        const handler = (payload) => {
            if (!pred(payload)) return
            clearTimeout(timer)
            s.off(event, handler)
            resolve(payload)
        }
        const timer = setTimeout(() => {
            s.off(event, handler)
            reject(new Error(`timeout waiting for ${event}`))
        }, timeoutMs)
        s.on(event, handler)
    })

export const eventsOf = (s, event, since = 0) => s.log.slice(since).filter((e) => e.event === event).map((e) => e.payload)
export const lastOf = (s, event) => eventsOf(s, event).at(-1)

export const fixtureCards = (lang = 'en', dir = FIXTURE_PACKS_DIR, pack = 'test_pack') =>
    JSON.parse(fs.readFileSync(path.join(dir, pack, 'cards', `${lang}.json`), 'utf8'))

export const deepSome = (value, pred, skipKeys = []) => {
    if (value === null || typeof value !== 'object') return false
    if (pred(value)) return true
    return Object.entries(value).some(([key, v]) => !skipKeys.includes(key) && deepSome(v, pred, skipKeys))
}

export const startTwoPlayerGame = async (url, settings = {}) => {
    const a = await client(url)
    const b = await client(url)
    const created = await ack(a, 'room:create', { hostName: 'A', language: 'en' })
    const lobbyId = created.lobbyId
    await ack(b, 'room:join', { lobbyId, name: 'B', language: 'en' })
    await ack(a, 'room:settings-update', {
        lobbyId,
        settings: { roundCount: 1, selectionLockTimeMs: 2000, czarRatingTimeMs: 10000, ...settings },
    })
    a.emit('packs:update', { lobbyId, packs: ['test_pack'] })
    await waitFor(b, 'packs:updated')
    const started = await ack(a, 'room:phase-set', { lobbyId, phase: 'starting' })
    if (started?.error) throw new Error(`start failed: ${started.error}`)
    const boardA = waitFor(a, 'board:round-started')
    await ack(a, 'player:ready', { lobbyId, ready: true })
    await ack(b, 'player:ready', { lobbyId, ready: true })
    await boardA
    return { a, b, lobbyId }
}

export const handOf = (s) => lastOf(s, 'room:player-cards-updated')?.cards ?? []

export const closeAll = (...sockets) => sockets.forEach((s) => s?.close())
