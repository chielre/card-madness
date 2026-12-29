import { envPath } from "../utils/paths.js"

export const PACKS_DIR = envPath("PACKS_DIR", "packs")

export const stateFile = () =>
    process.env.STATE_FILE?.trim().toLowerCase() === "off" ? null : envPath("STATE_FILE", "server/data/lobbies.json")
