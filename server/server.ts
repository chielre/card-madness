import { createServer } from 'http'
import { Server } from 'socket.io'
import dotenv from "dotenv"

import { games, socketRooms } from './state/store.js'
import { registerHandlers } from './io/registerHandlers.js'
import { registerAdminNamespace } from './io/admin.handlers.js'
import { startConsole } from './console.js'
import { createMonitoring } from "./utils/monitoring.js"
import { updatePacksOnStart } from "./services/PackService.js"
import { stopAllBotLoops } from "./services/botService.js"
import { clearAllTimers } from "./utils/timers.js"
import { createOriginCheck } from "./utils/origins.js"
import { envFlag, isDevStage } from "./utils/env.js"
import { ADMIN_TOKEN_MIN_LENGTH, RESTART_DELAY_MS, RESTART_EXIT_CODE } from "./config/admin.js"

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
    ADMIN_TOKEN: (process.env.ADMIN_TOKEN ?? "").trim(),
}

await updatePacksOnStart()

const originCheck = createOriginCheck(environment.WS_ORIGINS, { dev: isDevStage() })
if (originCheck.warning) console.warn(originCheck.warning)

const adminToken = environment.ADMIN_TOKEN.length >= ADMIN_TOKEN_MIN_LENGTH ? environment.ADMIN_TOKEN : null
if (environment.ADMIN_TOKEN && !adminToken) console.warn(`ADMIN_TOKEN is shorter than ${ADMIN_TOKEN_MIN_LENGTH} characters, the admin panel stays disabled`)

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

io.on('connection', (socket) => {
    registerHandlers({ io, socket, games, socketRooms })
})

const consoleTimer = startConsole({ io, games, intervalMs: environment.CONSOLE_INTERVAL })

const shutdown = (reason: string, exitCode = 0) => {
    console.log(`${reason}, shutting down`)
    clearInterval(consoleTimer)
    monitoring?.stop()
    stopAllBotLoops()
    clearAllTimers()
    io.close(() => process.exit(exitCode))
    setTimeout(() => process.exit(exitCode), 3000).unref()
}

registerAdminNamespace({
    io,
    games,
    socketRooms,
    token: adminToken,
    restart: () => {
        setTimeout(() => shutdown("Restart requested from the admin panel", RESTART_EXIT_CODE), RESTART_DELAY_MS)
        return RESTART_EXIT_CODE
    },
})

httpServer.listen(environment.WS_PORT, environment.WS_HOST)

process.once("SIGINT", () => shutdown("SIGINT received"))
process.once("SIGTERM", () => shutdown("SIGTERM received"))
