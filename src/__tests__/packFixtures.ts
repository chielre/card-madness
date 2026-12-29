import { vi } from 'vitest'
import { loadCards } from '@/utils/cards'
import { setPacks, type ServerPack } from '@/utils/packs'

export const CARDS = {
    en: {
        czar_questions: ['Who <b>tests</b>?', 'Who waits?'],
        black: ['Test question about :answer.', 'First :answer, then :answer.', ':name likes :answer, says :name.'],
        white: ['A test answer', 'A "quoted" answer', 'The hat of :name', 'A fourth answer', 'A fifth answer'],
    },
    nl: {
        czar_questions: ['Wie <b>test</b> er?'],
        black: ['Testvraag over :answer.', 'Eerst :answer, dan :answer.', ':name houdt van :answer, zegt :name.'],
        white: ['Een testantwoord', 'Een "geciteerd" antwoord', 'De hoed van :name', 'Een vierde antwoord', 'Een vijfde antwoord'],
    },
}

const FILES: Record<string, unknown> = {
    '/packs/cm_base/1/cards.json': CARDS.en,
    '/packs/cm_base/2/cards.json': CARDS.nl,
    '/packs/other/3/cards.json': { black: ['Other :answer.'], white: ['Other answer'] },
}

export const PACKS: ServerPack[] = [
    {
        id: 'cm_base', name: 'Test pack', description: 'A pack for the tests',
        translations: { nl: { name: 'Testpack', description: 'Een pack voor de tests' } },
        language: { fallback: 'en', supported_languages: ['en', 'nl'] }, background: ['#111111', '#222222'], deprecatedNote: null,
        assets: { background: '/packs/cm_base/4/background.png', logo: '/packs/cm_base/5/logo.png' },
        cards: { en: '/packs/cm_base/1/cards.json', nl: '/packs/cm_base/2/cards.json' },
        czarQuestionCount: 2,
    },
    {
        id: 'other', nsfw: true, extension: { base_pack: 'cm_base' }, deprecatedNote: 'Gone soon',
        assets: { logo: '/packs/other/6/logo.png', partner: '/packs/other/7/partner.png', music: '/packs/other/8/music.mp3' },
        cards: { en: '/packs/other/3/cards.json', nl: '/packs/other/3/cards.json' },
        czarQuestionCount: 0,
    },
]

export const respondWithCards = async (url: string) => {
    const body = FILES[new URL(url).pathname]
    return { ok: !!body, status: body ? 200 : 404, json: async () => body } as Response
}

export const installPacks = async () => {
    vi.stubGlobal('fetch', vi.fn(respondWithCards))
    setPacks(PACKS)
    for (const language of ['en', 'nl']) await loadCards(PACKS.map((pack) => pack.id), language)
}
