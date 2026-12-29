import fs from 'node:fs'
import path from 'node:path'
import { ensureBotLoop } from './botService.js'
import { resumeLobbyTimers } from './phaseFlowService.js'
import { scheduleRemoval } from './sessionService.js'
import { trackJoin } from './socketRoomService.js'
import { normalizeLobbySettings } from '../config/lobbySettings.js'
import { STATE_MAX_AGE_MS, STATE_SAVE_INTERVAL_MS, STATE_VERSION, restoreGraceMs } from '../config/session.js'
import { phaseTimers, roundTimers, selectionLockTimers } from '../state/store.js'
import { safe } from '../utils/safe.js'
import type { Games, Room } from '../types/Room.js'

type SavedLobby = { game: Room, phaseEndsAt: number | null, roundEndsAt: number | null, locks: [string, number][] }
type Ctx = { io: any, games: Games, socketRooms: Map<string, Set<string>>, file: string }

const serializeLobbies = (games: Games) => JSON.stringify([...games.values()].map((game): SavedLobby => ({
    game,
    phaseEndsAt: phaseTimers.get(game.lobbyId)?.expiresAt ?? null,
    roundEndsAt: roundTimers.get(game.lobbyId)?.expiresAt ?? null,
    locks: [...(selectionLockTimers.get(game.lobbyId) ?? [])].map(([playerId, lock]) => [playerId, lock.expiresAt]),
})))

const envelope = (lobbies: string) => `{"version":${STATE_VERSION},"savedAt":${Date.now()},"lobbies":${lobbies}}`

const readState = (file: string): { savedAt: number, lobbies: SavedLobby[] } | null => {
    if (!fs.existsSync(file)) return null
    try {
        const state = JSON.parse(fs.readFileSync(file, 'utf8'))
        if (state.version !== STATE_VERSION || !Array.isArray(state.lobbies)) return null
        return Date.now() - state.savedAt <= STATE_MAX_AGE_MS ? state : null
    } catch (err) {
        console.error('[state] unreadable, starting empty', err)
        fs.renameSync(file, `${file}.corrupt`)
        return null
    }
}

const restoreState = ({ io, games, socketRooms, file }: Ctx) => {
    const state = readState(file)
    for (const { game, phaseEndsAt, roundEndsAt, locks } of state?.lobbies ?? []) {
        safe('restore-lobby', () => {
            const { lobbyId } = game
            const remaining = (endsAt: number | null) => endsAt === null ? null : Math.max(1000, endsAt - state.savedAt)
            game.settings = normalizeLobbySettings(game.settings)
            games.set(lobbyId, game)
            for (const player of game.players) {
                if (player.isBot) continue
                trackJoin(socketRooms, player.id, lobbyId)
                scheduleRemoval({ io, games, socketRooms, playerId: player.id, delayMs: restoreGraceMs() })
            }
            resumeLobbyTimers({
                io,
                games,
                lobbyId,
                phaseMs: remaining(phaseEndsAt),
                roundMs: remaining(roundEndsAt),
                locks: locks.map(([playerId, endsAt]) => ({ playerId, delayMs: remaining(endsAt) })),
            })
            if (game.players.some((p) => p.isBot)) ensureBotLoop({ io, games, lobbyId })
        })()
    }
    if (games.size) console.log(`Restored ${games.size} lobbies`)
}

export const startPersistence = (ctx: Ctx) => {
    const { games, file } = ctx
    fs.mkdirSync(path.dirname(file), { recursive: true })
    restoreState(ctx)

    let lastSaved = ''
    let saving = false
    let stopped = false

    const save = async () => {
        if (saving) return
        const lobbies = serializeLobbies(games)
        if (lobbies === lastSaved) return
        saving = true
        try {
            await fs.promises.writeFile(`${file}.tmp`, envelope(lobbies), { mode: 0o600 })
            if (stopped) return
            await fs.promises.rename(`${file}.tmp`, file)
            lastSaved = lobbies
        } finally {
            saving = false
        }
    }
    const timer = setInterval(safe('state-save', save), STATE_SAVE_INTERVAL_MS)

    return {
        stop: () => {
            stopped = true
            clearInterval(timer)
            fs.writeFileSync(`${file}.final`, envelope(serializeLobbies(games)), { mode: 0o600 })
            fs.renameSync(`${file}.final`, file)
        },
    }
}
