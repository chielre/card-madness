import { shallowRef } from "vue"
import { getActiveLanguage } from "@/utils/activeLanguage"
import { serverFileUrl } from "@/utils/serverUrl"

export type PackTranslation = {
    name?: string
    description?: string
}

/** A pack as the server sends it in session:hello. Mirrored in types/Pack.ts of the server repository. */
export type ServerPack = {
    id: string
    name?: string
    author?: {
        name?: string
        link?: string | null
    }
    description?: string
    translations?: Record<string, PackTranslation>
    nsfw?: boolean
    extension?: { base_pack?: string }
    language?: {
        fallback?: string
        supported_languages?: string[]
    }
    background?: string[]
    gradient_from?: string
    gradient_to?: string
    deprecatedNote: string | null
    assets: { background?: string; logo?: string; partner?: string; author?: string; music?: string }
    cards: Record<string, string>
    czarQuestionCount: number
}

export type ResolvedPack = Pick<ServerPack, "id" | "author" | "translations" | "extension" | "language"> & {
    name: string
    description: string
    nsfw: boolean
    bgUrl: string
    logoUrl: string
    partnerUrl: string
    authorUrl: string
    musicUrl: string
    cardUrls: Record<string, string>
    czarQuestionCount: number
    backgroundColors: string[]
    deprecated: boolean
    deprecatedNote: string
}

const DEFAULT_GRADIENT_FROM = "#111827"
const DEFAULT_GRADIENT_TO = "#4b5563"

const packs = shallowRef<ResolvedPack[]>([])

function normalizeBackgroundColors(meta: ServerPack): string[] {
    const input = Array.isArray(meta.background) ? meta.background : []
    const colors = input.map((value) => String(value).trim()).filter(Boolean)
    if (colors.length >= 2) return colors
    if (colors.length === 1) return [colors[0], colors[0]]

    return [meta.gradient_from ?? DEFAULT_GRADIENT_FROM, meta.gradient_to ?? DEFAULT_GRADIENT_TO]
}

const fileUrl = (path?: string) => (path ? serverFileUrl(path) : "")

const toResolvedPack = (meta: ServerPack): ResolvedPack => ({
    id: meta.id,
    name: meta.name ?? meta.id,
    author: meta.author,
    description: meta.description ?? "",
    translations: meta.translations,
    nsfw: meta.nsfw ?? false,
    extension: meta.extension,
    language: meta.language,
    bgUrl: fileUrl(meta.assets.background),
    logoUrl: fileUrl(meta.assets.logo),
    partnerUrl: fileUrl(meta.assets.partner),
    authorUrl: fileUrl(meta.assets.author),
    musicUrl: fileUrl(meta.assets.music),
    cardUrls: Object.fromEntries(Object.entries(meta.cards).map(([language, path]) => [language, fileUrl(path)])),
    czarQuestionCount: meta.czarQuestionCount ?? 0,
    backgroundColors: normalizeBackgroundColors(meta),
    deprecated: meta.deprecatedNote !== null,
    deprecatedNote: meta.deprecatedNote ?? "",
})

export function setPacks(list: ServerPack[]) {
    packs.value = list.map(toResolvedPack)
}

function localizePack(pack: ResolvedPack): ResolvedPack {
    const language = getActiveLanguage()
    const fallbackLanguage = pack.language?.fallback?.trim()
    const translations = pack.translations ?? {}

    const pick = (field: keyof PackTranslation, fallback: string) =>
        translations[language]?.[field]?.trim()
        || (fallbackLanguage ? translations[fallbackLanguage]?.[field]?.trim() : "")
        || fallback

    return {
        ...pack,
        name: pick("name", pack.name),
        description: pick("description", pack.description),
    }
}

export function getBasePackById(id: string): ResolvedPack | null {
    return packs.value.find((p) => p.id === id) ?? null
}

export function resolvePacks(): ResolvedPack[] {
    return packs.value.map(localizePack)
}
