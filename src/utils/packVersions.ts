import { getCardsByLanguage } from '@/utils/cards'

type Cards = { black?: string[]; white?: string[] }

// Mirrored in utils/packVersions.ts of the server repository (card-madness-server): both sides must produce the same value for the same cards.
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

export const packVersion = (cardsByLanguage: Record<string, Cards>) =>
    hashText(JSON.stringify(Object.keys(cardsByLanguage).sort().map((lang) =>
        [lang, cardsByLanguage[lang].black ?? [], cardsByLanguage[lang].white ?? []])))

let versions: Record<string, string> | null = null

const getClientPackVersions = () => {
    if (versions) return versions
    const byPack: Record<string, Record<string, Cards>> = {}
    for (const [language, packs] of Object.entries(getCardsByLanguage())) {
        for (const [packId, cards] of Object.entries(packs)) (byPack[packId] ??= {})[language] = cards
    }
    versions = Object.fromEntries(Object.entries(byPack).map(([id, cards]) => [id, packVersion(cards)]))
    return versions
}

export const findOutdatedPacks = (serverVersions: Record<string, string>, clientVersions = getClientPackVersions()) =>
    Object.keys(serverVersions).filter((id) => serverVersions[id] !== clientVersions[id])
