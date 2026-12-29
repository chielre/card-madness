import { createServer } from 'http'
import { Server } from 'socket.io'
import dotenv from "dotenv"

import { games, socketRooms } from './state/store.js'
import { registerHandlers } from './io/registerHandlers.js'
import { startConsole } from './console.js'
import { createMonitoring } from "./utils/monitoring.js"
import { updatePacksOnStart } from "./services/PackService.js"
import { stopAllBotLoops } from "./services/botService.js"
import { cancelAllRemovals, identifySocket } from "./services/sessionService.js"
import { startPersistence } from "./services/persistenceService.js"
import { stateFile } from "./config/paths.js"
import { clearAllTimers } from "./utils/timers.js"
import { createOriginCheck } from "./utils/origins.js"
import { envFlag, isDevStage } from "./utils/env.js"

dotenv.config({ path: "../.env", quiet: true })

process.on("uncaughtException", (err) => console.error("[uncaughtException]", err))
process.on("unhandledRejection", (err) => console.error("[unhandledRejection]", err))

const environment = {
    WS_HOST: process.env.SERVER_WS_HOST || "127.0.0.1",
    WS_PORT: Number(process.env.SERVER_WS_PORT || 3001),
    WS_ORIGINS: process.env.SERVER_WS_ORIGINS ?? process.env.WS_ORIGINS,
    METRICS_ENABLED: envFlag("METRICS_ENABLED"),
    METRICS_HOST: process.env.METRICS_HOST || "127.0.0.1",
    METRICS_PORT: Number(process.env.METRICS_PORT || 9100),
    CONSOLE_INTERVAL: Number(process.env.CONSOLE_INTERVAL || 1000),
}

await updatePacksOnStart()

const originCheck = createOriginCheck(environment.WS_ORIGINS, { dev: isDevStage() })
if (originCheck.warning) console.warn(originCheck.warning)

const httpServer = createServer()
const io = new Server(httpServer, {
    cors: {
        origin: (origin, cb) => originCheck.isAllowed(origin) ? cb(null, true) : cb(new Error("Not allowed by CORS")),
        methods: ['GET', 'POST'],
    },
})

const monitoring = environment.METRICS_ENABLED
    ? createMonitoring({
        getLobbiesCount: () => games.size,
        getSocketsCount: () => io.engine.clientsCount,
        metricsHost: environment.METRICS_HOST,
        metricsPort: environment.METRICS_PORT,
    })
    : null

io.use(identifySocket)
io.on('connection', (socket) => {
    registerHandlers({ io, socket, games, socketRooms })
})

const statePath = stateFile()
const persistence = statePath ? startPersistence({ io, games, socketRooms, file: statePath }) : null

httpServer.listen(environment.WS_PORT, environment.WS_HOST)

const consoleTimer = startConsole({ io, games, intervalMs: environment.CONSOLE_INTERVAL })

const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down`)
    clearInterval(consoleTimer)
    monitoring?.stop()
    try {
        persistence?.stop()
    } catch (err) {
        console.error('[state] final save failed', err)
    }
    stopAllBotLoops()
    clearAllTimers()
    io.close(() => {
        cancelAllRemovals()
        process.exit(0)
    })
    setTimeout(() => process.exit(0), 3000).unref()
}
process.once("SIGINT", () => shutdown("SIGINT"))
process.once("SIGTERM", () => shutdown("SIGTERM"))
