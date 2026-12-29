import { shallowReactive } from "vue"
import { getBasePackById } from "@/utils/packs"
import { getActiveLanguage } from "@/utils/activeLanguage"

type CardPackRaw = { black: string[]; white: string[]; czar_questions?: string[] }

export type WhiteCardInput = {
    pack: string
    card_id: number
    name?: string
    names?: string[]
    blank?: boolean
    text?: string
}

export type BlackCardInput = {
    pack: string
    card_id: number
    names?: string[]
}

export type ResolvedCard = WhiteCardInput & {
    text: string
    unfilled?: boolean
}

const RETRY_DELAYS_MS = [1000, 3000, 10_000]

const cardsByUrl = shallowReactive(new Map<string, CardPackRaw>())
const latestCardsByPack = new Map<string, CardPackRaw>()
const loading = new Map<string, Promise<void>>()

const cardsUrl = (packId: string, language: string) => {
    const urls = getBasePackById(packId)?.cardUrls ?? {}
    return urls[language] ?? Object.values(urls)[0] ?? null
}

async function fetchCards(url: string): Promise<CardPackRaw> {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const json = await res.json()
    if (!Array.isArray(json?.black) || !Array.isArray(json?.white)) throw new Error("Invalid cards json")
    return json
}

async function loadWithRetries(packId: string, url: string) {
    for (let attempt = 0; ; attempt += 1) {
        try {
            const cards = await fetchCards(url)
            latestCardsByPack.set(packId, cards)
            cardsByUrl.set(url, cards)
            return
        } catch (err) {
            console.warn("[cards] could not load", url, err)
            if (attempt >= RETRY_DELAYS_MS.length) return
            await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]))
        }
    }
}

function loadPack(packId: string, language: string): Promise<void> {
    const url = cardsUrl(packId, language)
    if (!url || cardsByUrl.has(url)) return Promise.resolve()
    if (!loading.has(url)) loading.set(url, loadWithRetries(packId, url).finally(() => loading.delete(url)))
    return loading.get(url)!
}

export async function loadCards(packIds: string[], language = getActiveLanguage()) {
    await Promise.all(packIds.map((packId) => loadPack(packId, language)))
}

// Starts the download when needed. Until it is done the pack keeps its previous texts, so a hand does not disappear when the language changes.
function getPackCards(packId: string, language: string): CardPackRaw | null {
    const url = cardsUrl(packId, language)
    if (!url) return null
    const cards = cardsByUrl.get(url)
    if (cards) return cards
    void loadPack(packId, language)
    return latestCardsByPack.get(packId) ?? null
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
    const text = getPackCards(card.pack, language)?.black[card.card_id]
    if (!text) return 0
    return (text.match(/:answer/g) ?? []).length
}

export function resolveWhiteCards(cards: WhiteCardInput[], language = getActiveLanguage()): ResolvedCard[] {
    return cards.map(({ pack, card_id, name, names, blank, text: ownText }) => {
        if (blank) return { pack, card_id, blank, text: escapeHtml(ownText ?? ''), unfilled: ownText === undefined }
        if (!getBasePackById(pack)) throw new Error(`Unknown pack: ${pack}`)

        const packJson = getPackCards(pack, language)
        if (!packJson) throw new Error(`Cards not loaded for pack: ${pack}`)

        const text = packJson.white?.[card_id]
        if (!text) throw new Error(`Unknown white card_id ${card_id} in pack ${pack}`)

        return { pack: pack, card_id: card_id, name: name, text: hydrateCardText(text, name, names) }
    })
}

export const isWrittenCard = (card?: Partial<ResolvedCard> | null) => !!card?.blank && !card.unfilled

// Shrinks with the length, so that even a text of only wide letters stays inside the card.
export const writtenTextSize = (length: number, max: number, width = 100) => Math.min(max, width / Math.sqrt(Math.max(1, length)))

const htmlLength = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&#?\w+;/g, '_').length

export function whiteCardFaceHtml(card?: Partial<ResolvedCard> | null): string {
    const text = card?.text ?? ''
    if (!isWrittenCard(card)) return text
    return `<div class="card-written__text" style="font-size: ${writtenTextSize(htmlLength(text), 14.5).toFixed(2)}cqw">${text}</div>`
}

const BLACK_CARD_FONT_PX = 16.8
const BLACK_CARD_TEXT_WIDTH_PX = 160

export function blackCardFontSize(answers: (Partial<ResolvedCard> | null)[], blackCardHtml: string): string {
    if (!answers.some(isWrittenCard)) return ''
    const length = htmlLength(blackCardHtml) + answers.reduce((total, card) => total + htmlLength(card?.text ?? ''), 0)
    return `${writtenTextSize(length, BLACK_CARD_FONT_PX, BLACK_CARD_TEXT_WIDTH_PX).toFixed(2)}px`
}

export function tryResolveWhiteCards(cards: WhiteCardInput[], language = getActiveLanguage()): ResolvedCard[] {
    const resolved: ResolvedCard[] = []
    for (const card of cards) {
        if (!card.blank && getBasePackById(card.pack) && !getPackCards(card.pack, language)) continue
        try {
            resolved.push(...resolveWhiteCards([card], language))
        } catch (err) {
            console.warn('[cards] skipped unknown white card', card, err)
        }
    }
    return resolved
}

export function resolveBlackCard(card: BlackCardInput, answerHtml?: string | string[], language = getActiveLanguage()): ResolvedCard {
    if (!getBasePackById(card.pack)) throw new Error(`Unknown pack: ${card.pack}`)

    const packJson = getPackCards(card.pack, language)
    if (!packJson) throw new Error(`Cards not loaded for pack: ${card.pack}`)

    const text = packJson.black?.[card.card_id]
    if (!text) throw new Error(`Unknown black card_id ${card.card_id} in pack ${card.pack}`)

    return { pack: card.pack, card_id: card.card_id, text: hydrateCardText(text, undefined, card.names, answerHtml) }
}

export type CzarQuestionRef = { pack: string; question_id: number }

export function resolveCzarQuestion({ pack, question_id }: CzarQuestionRef, language = getActiveLanguage()): string | null {
    return getPackCards(pack, language)?.czar_questions?.[question_id] ?? null
}

export function getCzarQuestionTexts(packIds: string[], language = getActiveLanguage()): string[] {
    return packIds.flatMap((packId) => getPackCards(packId, language)?.czar_questions ?? [])
}

export type SampleCard = { color: 'black' | 'white'; text: string }

export function shuffled<T>(items: T[]): T[] {
    const copy = [...items]
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
}

export function getPackSampleCards(packId: string, count = 10, names: string[] = [], language = getActiveLanguage()): SampleCard[] {
    const packJson = getPackCards(packId, language)
    if (!packJson) return []
    const name = () => (names.length ? names[Math.floor(Math.random() * names.length)] : undefined)
    const blackCount = Math.min(Math.ceil(count * 0.4), packJson.black?.length ?? 0)
    const whiteCount = Math.min(count - blackCount, packJson.white?.length ?? 0)
    const black = shuffled(packJson.black ?? []).slice(0, blackCount).map((text) => ({ color: 'black' as const, text: hydrateCardText(text, name()) }))
    const white = shuffled(packJson.white ?? []).slice(0, whiteCount).map((text) => ({ color: 'white' as const, text: hydrateCardText(text, name()) }))
    return shuffled([...black, ...white])
}
