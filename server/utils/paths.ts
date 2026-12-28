import path from "node:path"
import { fileURLToPath } from "node:url"

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..")

export const envPath = (name: string, fallback: string) =>
    path.resolve(PROJECT_ROOT, process.env[name]?.trim() || fallback)
