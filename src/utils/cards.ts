import { getBasePackById } from "@/utils/packs"
import { getActiveLanguage } from "@/utils/activeLanguage"

type CardPackRaw = { black: string[]; white: string[] }

export type WhiteCardInput = {
    pack: string
    card_id: number
    name?: string
    names?: string[]
}

export type BlackCardInput = {
    pack: string
    card_id: number
    names?: string[]
}

export type ResolvedCard = WhiteCardInput & {
    text: string
}

type GlobJsonMap = Record<string, CardPackRaw>

const DEFAULT_LANGUAGE = "nl"

const cardJsons = import.meta.glob("/packs/*/cards/*.json", {
    eager: true,
    import: "default",
}) as GlobJsonMap

type CardsByPack = Record<string, CardPackRaw>
const cardsByLanguage: Record<string, CardsByPack> = {}

function parseCardPath(filePath: string) {
    const parts = filePath.split("/")
    const packId = parts[2] ?? ""
    const langFile = parts[4] ?? ""
    const language = langFile.replace(/\.json$/i, "")
    return { packId, language }
}

function buildCardsByLanguage() {
    if (Object.keys(cardsByLanguage).length) return

    for (const [path, json] of Object.entries(cardJsons)) {
        const { packId, language } = parseCardPath(path)
        if (!packId || !language) continue
        cardsByLanguage[language] = cardsByLanguage[language] ?? {}
        cardsByLanguage[language][packId] = json
    }
}

export function getCardsByLanguage() {
    buildCardsByLanguage()
    return cardsByLanguage
}

const cardsByPackCache = new Map<string, Record<string, CardPackRaw>>()

function getCardsByPack(language = DEFAULT_LANGUAGE): Record<string, CardPackRaw> {
    const cached = cardsByPackCache.get(language)
    if (cached) return cached

    buildCardsByLanguage()
    const result: Record<string, CardPackRaw> = {}
    const packIds = new Set<string>()

    for (const packMap of Object.values(cardsByLanguage)) {
        Object.keys(packMap).forEach((packId) => packIds.add(packId))
    }

    for (const packId of packIds) {
        const pack = getBasePackById(packId)
        const supported = pack?.language?.supported_languages
        const allowRequested = !supported || supported.includes(language)
        const fallbackLanguage = pack?.language?.fallback?.trim() || DEFAULT_LANGUAGE
        const candidates = [
            allowRequested ? language : "",
            fallbackLanguage,
            DEFAULT_LANGUAGE,
        ].filter(Boolean)

        const picked = candidates
            .map((lang) => cardsByLanguage[lang]?.[packId])
            .find(Boolean)

        if (picked) result[packId] = picked
    }

    cardsByPackCache.set(language, result)
    return result
}

function escapeHtml(value: string) {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;")
}

function formatName(name?: string) {
    if (!name) return ""
    return `<span class="card-name">${escapeHtml(name)}</span>`
}

function formatAnswerHtml(answerHtml?: string) {
    const value = answerHtml && answerHtml.trim() ? answerHtml : "______"
    return `<span class="card-answer">${value}</span>`
}

export function hydrateCardText(text: string, name?: string, names?: string[], answerHtml?: string | string[]) {
    let nameIndex = 0
    let answerIndex = 0
    const hasNames = Array.isArray(names) && names.length > 0
    const answers = Array.isArray(answerHtml) ? answerHtml : null
    return escapeHtml(text)
        .replace(/:name/g, () => {
            if (hasNames) {
                const value = names[nameIndex] ?? names[names.length - 1] ?? ""
                nameIndex += 1
                return formatName(value)
            }
            return formatName(name)
        })
        .replace(/:answer/g, () => {
            const value = answers ? answers[answerIndex] : (answerHtml as string | undefined)
            answerIndex += 1
            return formatAnswerHtml(value)
        })
}

/** Number of :answer slots a black card has (= the size of the set it expects). */
export function getBlackCardAnswerCount(card: BlackCardInput, language = getActiveLanguage()): number {
    const cardsByPack = getCardsByPack(language)
    const text = cardsByPack[card.pack]?.black?.[card.card_id]
    if (!text) return 0
    return (text.match(/:answer/g) ?? []).length
}

export function resolveWhiteCards(cards: WhiteCardInput[], language = getActiveLanguage()): ResolvedCard[] {
    const cardsByPack = getCardsByPack(language)

    return cards.map(({ pack, card_id, name, names }) => {
        if (!getBasePackById(pack)) throw new Error(`Unknown pack: ${pack}`)

        const packJson = cardsByPack[pack]
        if (!packJson) throw new Error(`Missing cards json for pack: ${pack}`)

        const text = packJson.white?.[card_id]
        if (!text) throw new Error(`Unknown white card_id ${card_id} in pack ${pack}`)

        return { pack: pack, card_id: card_id, name: name, text: hydrateCardText(text, name, names) }
    })
}

export function tryResolveWhiteCards(cards: WhiteCardInput[], language = getActiveLanguage()): ResolvedCard[] {
    const resolved: ResolvedCard[] = []
    for (const card of cards) {
        try {
            resolved.push(...resolveWhiteCards([card], language))
        } catch (err) {
            console.warn('[cards] skipped unknown white card', card, err)
        }
    }
    return resolved
}

export function resolveBlackCard(card: BlackCardInput, answerHtml?: string | string[], language = getActiveLanguage()): ResolvedCard {
    const cardsByPack = getCardsByPack(language)

    if (!getBasePackById(card.pack)) throw new Error(`Unknown pack: ${card.pack}`)

    const packJson = cardsByPack[card.pack]
    if (!packJson) throw new Error(`Missing cards json for pack: ${card.pack}`)

    const text = packJson.black?.[card.card_id]
    if (!text) throw new Error(`Unknown black card_id ${card.card_id} in pack ${card.pack}`)

    return { pack: card.pack, card_id: card.card_id, text: hydrateCardText(text, undefined, card.names, answerHtml) }
}

export type SampleCard = { color: 'black' | 'white'; text: string }

function shuffled<T>(items: T[]): T[] {
    const copy = [...items]
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
}

export function getPackSampleCards(packId: string, count = 10, names: string[] = [], language = getActiveLanguage()): SampleCard[] {
    const packJson = getCardsByPack(language)[packId]
    if (!packJson) return []
    const name = () => (names.length ? names[Math.floor(Math.random() * names.length)] : undefined)
    const blackCount = Math.min(Math.ceil(count * 0.4), packJson.black?.length ?? 0)
    const whiteCount = Math.min(count - blackCount, packJson.white?.length ?? 0)
    const black = shuffled(packJson.black ?? []).slice(0, blackCount).map((text) => ({ color: 'black' as const, text: hydrateCardText(text, name()) }))
    const white = shuffled(packJson.white ?? []).slice(0, whiteCount).map((text) => ({ color: 'white' as const, text: hydrateCardText(text, name()) }))
    return shuffled([...black, ...white])
}
