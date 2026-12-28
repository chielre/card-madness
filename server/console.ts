import logUpdate from 'log-update'
import chalk from 'chalk'

const fmtUptime = (ms: number) => {
    const s = Math.floor(ms / 1000)
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}


export const startConsole = ({ io, games, intervalMs = 1000 }) => {
    if (!process.stdout.isTTY) {
        console.log("Card Madness server started")
        return null
    }
    const startedAt = Date.now()
    const updateConsole = () => {
        logUpdate([
            `${chalk.green("●")} ${chalk.bold("Sockets")}: ${io.of("/").sockets.size}`,
            `${chalk.cyan("●")} ${chalk.bold("Lobbies")}: ${games.size}`,
            `${chalk.yellow("●")} ${chalk.bold("Uptime")}: ${fmtUptime(Date.now() - startedAt)}`,
        ].join("\n"))
    }
    updateConsole()
    return setInterval(updateConsole, Math.max(250, intervalMs))
}
