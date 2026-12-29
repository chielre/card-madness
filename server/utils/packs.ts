import fs from "node:fs"
import path from "node:path"
import { PACKS_DIR } from "../config/paths.js"
import type { PackMeta } from "../types/Pack.js"

let _packs: PackMeta[] | null = null

function loadPacks() {
    if (_packs) return _packs
    if (!fs.existsSync(PACKS_DIR)) {
        _packs = []
        return _packs
    }

    const packDirs = fs.readdirSync(PACKS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)

    _packs = packDirs.map((packId) => {
        const packJsonPath = path.join(PACKS_DIR, packId, "pack.json")
        let data: Record<string, unknown> = {}
        try {
            const raw = fs.readFileSync(packJsonPath, "utf8").trim()
            data = raw ? JSON.parse(raw) : {}
        } catch {
            data = {}
        }
        return { ...data, id: packId } as PackMeta
    })

    return _packs
}

export const getPacks = () => loadPacks()

export const getPackById = (id: string) => {
    if (!id) return null
    return loadPacks().find((p) => p.id === id) ?? null
}

export const packExists = (id: string) => !!getPackById(id)

export const _resetPacksCache = () => {
    _packs = null
}
