import fs from "node:fs"
import path from "node:path"
import { getPackById, getPacks, packExists } from "./packs.js"
import { PACKS_DIR } from "../config/paths.js"
import { DEFAULT_LANGUAGE, MAX_ANSWER_SLOTS, SUPPORTED_LANGUAGES } from "../config/cards.js"
import { randomInt } from "./random.js"
import type { BaseCard, BlackCard } from "../types/Cards.js"
import type { PackCards } from "../types/Pack.js"
import type { Room } from "../types/Room.js"

export const keyOf = (c: BaseCard): string => `${c.pack}:${c.card_id}`

/** Number of :answer slots in a black card's text (= the size of the set it expects). */
export const countAnswerSlots = (text?: string): number => (text?.match(/:answer/g) ?? []).length

const cardsCacheByLanguage = new Map<string, Record<string, PackCards>>()

const toCardLanguage = (language: string) => SUPPORTED_LANGUAGES.includes(language) ? language : DEFAULT_LANGUAGE

const isSafeLanguageCode = (value: unknown): value is string =>
    typeof value === "string" && /^[a-z]{2}(-[A-Z]{2})?$/.test(value)

const getPackFallbackLanguage = (packId: string) => {
    const fallback = getPackById(packId)?.language?.fallback
    return isSafeLanguageCode(fallback) ? fallback : DEFAULT_LANGUAGE
}

const getPackSupportedLanguages = (packId: string) => {
    const list = getPackById(packId)?.language?.supported_languages
    return Array.isArray(list) ? list : null
}

const resolvePackCardsFile = (packId: string, language: string) => {
    const cardsDir = path.join(PACKS_DIR, packId, "cards")
    const supported = getPackSupportedLanguages(packId)
    const candidates = [
        (!supported || supported.includes(language)) ? language : null,
        getPackFallbackLanguage(packId),
        DEFAULT_LANGUAGE,
    ]
    for (const lang of candidates) {
        if (!lang) continue
        const file = path.join(cardsDir, `${lang}.json`)
        if (fs.existsSync(file)) return file
    }
    return null
}

function loadCardsByPack(requestedLanguage = DEFAULT_LANGUAGE) {
    const language = toCardLanguage(requestedLanguage)
    const cached = cardsCacheByLanguage.get(language)
    if (cached) return cached

    const cardsByPack: Record<string, PackCards> = {}
    for (const { id: packId } of getPacks()) {
        const file = resolvePackCardsFile(packId, language)
        if (!file) continue
        try {
            const json = JSON.parse(fs.readFileSync(file, "utf8")) as PackCards
            cardsByPack[packId] = { black: json.black ?? [], white: json.white ?? [] }
        } catch {
        }
    }

    cardsCacheByLanguage.set(language, cardsByPack)
    return cardsByPack
}

export const getPackCards = (packId: string, language = DEFAULT_LANGUAGE) =>
    loadCardsByPack(language)[packId] ?? null

type WhitePool = { packIds: string[], cardsByPack: Record<string, PackCards> }

export const buildWhitePool = (game: Room, language = DEFAULT_LANGUAGE): WhitePool | { error: string } => {
    const packIds = (game.selectedPacks ?? []).filter(packExists)
    if (!packIds.length) return { error: "no_selected_packs" }

    const cardsByPack = loadCardsByPack(language)
    const eligiblePackIds = packIds.filter((packId) => cardsByPack[packId]?.white?.length)

    if (!eligiblePackIds.length) return { error: "no_white_cards" }
    return { packIds: eligiblePackIds, cardsByPack }
}

export const buildCardsInHandsSet = (game: Room) => {
    const used = new Set<string>()
    for (const p of game.players ?? []) {
        for (const c of p.white_cards ?? []) used.add(keyOf(c))
    }
    return used
}

export const pickUniqueRandomBlackCard = (game: Room, language = DEFAULT_LANGUAGE): BlackCard | null => {
    const used = new Set(
        Object.values(game.rounds ?? {})
            .map((r) => r?.blackCard)
            .filter(Boolean)
            .map(keyOf)
    )
    const cardsByPack = loadCardsByPack(language)
    const isDrawable = (pack: string, card_id: number) =>
        !used.has(keyOf({ pack, card_id })) &&
        countAnswerSlots(cardsByPack[pack]?.black?.[card_id]) <= MAX_ANSWER_SLOTS

    return pickFairCard({
        packIds: (game?.selectedPacks ?? []).filter(packExists),
        cardsOf: (packId) => cardsByPack[packId]?.black,
        isAvailable: isDrawable,
    })
}

export const pickFairWhiteCard = ({ packIds, cardsByPack, used }: {
    packIds: string[]
    cardsByPack: Record<string, PackCards>
    used: Set<string>
}) => pickFairCard({
    packIds,
    cardsOf: (packId) => cardsByPack[packId]?.white,
    isAvailable: (pack, card_id) => !used.has(keyOf({ pack, card_id })),
})

const pickFairCard = ({ packIds, cardsOf, isAvailable }: {
    packIds: string[]
    cardsOf: (packId: string) => string[] | undefined
    isAvailable: (packId: string, cardId: number) => boolean
}): BaseCard | null => {
    const eligiblePackIds = packIds.filter((packId) => (cardsOf(packId) ?? []).some((_, id) => isAvailable(packId, id)))
    if (!eligiblePackIds.length) return null

    const packId = eligiblePackIds[randomInt(eligiblePackIds.length)]
    const ids = (cardsOf(packId) ?? []).map((_, id) => id).filter((id) => isAvailable(packId, id))
    return { pack: packId, card_id: ids[randomInt(ids.length)] }
}

export const _resetCardsCache = () => cardsCacheByLanguage.clear()
