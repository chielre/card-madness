import fs from 'node:fs'
import path from 'node:path'
import { PACKS_DIR } from '../config/paths.js'
import { getPacks } from './packs.js'

// Mirrored in src/utils/packVersions.ts: both sides must produce the same value for the same cards.
export const hashText = (text: string) => {
    let h1 = 0xdeadbeef
    let h2 = 0x41c6ce57
    for (let i = 0; i < text.length; i += 1) {
        const ch = text.charCodeAt(i)
        h1 = Math.imul(h1 ^ ch, 2654435761)
        h2 = Math.imul(h2 ^ ch, 1597334677)
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

export const packVersion = (cardsByLanguage: Record<string, { black?: string[], white?: string[] }>) =>
    hashText(JSON.stringify(Object.keys(cardsByLanguage).sort().map((lang) =>
        [lang, cardsByLanguage[lang].black ?? [], cardsByLanguage[lang].white ?? []])))

let versions: Record<string, string> | null = null

export const getPackVersions = () => {
    if (versions) return versions
    versions = {}
    for (const { id } of getPacks()) {
        try {
            const dir = path.join(PACKS_DIR, id, 'cards')
            const cards = Object.fromEntries(fs.readdirSync(dir)
                .filter((file) => file.endsWith('.json'))
                .map((file) => [file.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))]))
            if (Object.keys(cards).length) versions[id] = packVersion(cards)
        } catch {
        }
    }
    return versions
}
