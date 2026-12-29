import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, extname, resolve } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const SERVER = resolve(ROOT, process.env.SERVER_REPO_DIR || '../card-madness-server')
if (!existsSync(join(SERVER, 'server.ts'))) {
    console.error(`Server repository not found in ${SERVER}. Clone card-madness-server next to this folder or set SERVER_REPO_DIR.`)
    process.exit(1)
}
const BUILTIN = new Set(['connect', 'disconnect', 'connect_error', 'error', 'connection', 'disconnecting'])

const ALLOW = {
    clientListensServerNeverEmits: [],
    serverEmitsClientIgnores: [
        'board:round-timer',
        'room:start-failed',
    ],
    clientEmitsServerIgnores: [],
    serverListensClientNeverEmits: [],
}

const walk = (dir, exts, out = []) => {
    for (const name of readdirSync(dir)) {
        if (['node_modules', 'dist', 'test', '__tests__'].includes(name)) continue
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full, exts, out)
        else if (exts.includes(extname(name))) out.push(full)
    }
    return out
}

const collect = (files, regexes) => {
    const found = new Set()
    for (const file of files) {
        const text = readFileSync(file, 'utf8')
        for (const re of regexes) {
            for (const m of text.matchAll(re)) {
                if (!BUILTIN.has(m[1])) found.add(m[1])
            }
        }
    }
    return found
}

const EVENT = `([a-z][a-z-]*:[a-z][a-z-]*)`
const ON = new RegExp(String.raw`\bsocket\.(?:on|once)\(\s*['"]${EVENT}['"]`, 'g')
const EMIT = new RegExp(String.raw`\b(?:emit|emitWithAck|emitAck|requestState)(?:<[^>()]*(?:\([^)]*\)[^>()]*)*>)?\(\s*['"]${EVENT}['"]`, 'g')
const SERVER_EMIT_HELPER = new RegExp(String.raw`\b(?:emitToEachPlayer|createTimerSlot)\([^()]*?['"]${EVENT}['"]`, 'g')
const SERVER_ON = new RegExp(String.raw`(?:\bsocket\.|[^.\w])(?:on|once)\(\s*['"]${EVENT}['"]`, 'g')
const HANDLER_KEY = new RegExp(String.raw`^\s*['"]([a-z][a-z-]*:[a-z][a-z-]*)['"]\s*:\s*(?:[A-Za-z_(]|async\b)`, 'gm')

const clientFiles = walk(join(ROOT, 'src'), ['.ts', '.vue'])
const serverDirs = ['io', 'services', 'utils', 'state', 'debug'].map((d) => join(SERVER, d))
const serverFiles = serverDirs.flatMap((d) => { try { return walk(d, ['.ts']) } catch { return [] } })
serverFiles.push(join(SERVER, 'server.ts'))

const clientOn = collect(clientFiles, [ON, HANDLER_KEY])
const clientEmit = collect(clientFiles, [EMIT])
const serverOn = collect(serverFiles, [SERVER_ON])
const serverEmit = collect(serverFiles, [EMIT, SERVER_EMIT_HELPER])

const diff = (a, b) => [...a].filter((x) => !b.has(x)).sort()
const report = {
    clientListensServerNeverEmits: diff(clientOn, serverEmit),
    serverEmitsClientIgnores: diff(serverEmit, clientOn),
    clientEmitsServerIgnores: diff(clientEmit, serverOn),
    serverListensClientNeverEmits: diff(serverOn, clientEmit),
}

let failed = false
for (const [key, list] of Object.entries(report)) {
    const unexpected = list.filter((e) => !ALLOW[key].includes(e))
    const allowed = list.filter((e) => ALLOW[key].includes(e))
    console.log(`${key}: ${list.length ? list.join(', ') : '-'}${allowed.length ? `  (allowed: ${allowed.join(', ')})` : ''}`)
    if (unexpected.length) failed = true
}
if (failed) {
    console.error('\nUnexpected socket contract differences (see above).')
    process.exit(1)
}
console.log('\nSocket contract OK')
