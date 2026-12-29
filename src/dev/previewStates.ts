import type { Component } from 'vue'
import { i18n } from '@/i18n'
import CreateLobbyPage from '@/pages/CreateLobby.vue'
import ConnectionErrorPage from '@/pages/ConnectionError.vue'
import MainPage from '@/pages/Main.vue'
import PublicLobbiesPage from '@/pages/PublicLobbies.vue'
import GameScreen from '@/components/screens/Game.vue'
import JoinScreen from '@/components/screens/Join.vue'
import IntroSplash from '@/components/screens/app/IntroSplash.vue'
import LoadingScreen from '@/components/screens/app/Loading.vue'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore } from '@/store/LobbyStore'
import { useUiStore } from '@/store/UiStore'
import { resolvePacks } from '@/utils/packs'
import { serverNow } from '@/utils/serverClock'
import {
    CZAR_VOTE_OPEN_SECONDS, CZAR_RESULT_SECONDS, ME, REVEAL_SECONDS, askCzarQuestion, blankCard, buildRound, recordCzarVotes, playerId, resolveRating, seedLobby, showCzarPick, startRound, startRoundTimer, vote,
    type RoundOptions, type SeedOptions,
} from './previewData'

export type PreviewContext = {
    players: number
    wait: (seconds: number) => Promise<void>
    skip: (seconds: number) => Promise<void>
}

export type PreviewState = {
    id: string
    group: string
    title: string
    component: Component
    inGameShell?: boolean
    props?: Record<string, unknown>
    players?: number
    cardFillFails?: boolean
    finishesCzarVote?: boolean
    lobbyList?: 'filled' | 'empty' | 'loading'
    seed?: (ctx: PreviewContext) => void
    run?: (ctx: PreviewContext) => void | Promise<void>
}

const t = (key: string, params: Record<string, unknown> = {}) => i18n.global.t(key, params)
const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i)

const page = (id: string, group: string, title: string, component: Component, extra: Partial<PreviewState> = {}): PreviewState =>
    ({ id, group, title, component, ...extra })

const game = (
    id: string, group: string, title: string,
    seed: (players: number) => Omit<SeedOptions, 'players'>,
    extra: Partial<PreviewState> = {},
): PreviewState => ({
    id, group, title, component: GameScreen, inGameShell: true,
    seed: ({ players }) => seedLobby({ ...seed(players), players }),
    ...extra,
})

const board = (round: (players: number) => RoundOptions, options: Partial<SeedOptions> = {}) =>
    (players: number) => ({ phase: 'board', round: buildRound(round(players)), ...options })

const allPlayed = (czar: number, answers = 1) => (players: number): RoundOptions => {
    const played = range(0, players).filter((index) => index !== czar)
    return { czar, played, locked: played, answers, open: true }
}

const enterCzarPhase = () => {
    const lobby = useLobbyStore()
    const durationMs = 77_000
    lobby.setPhaseTimer('czar', durationMs, serverNow() + 55_000)
    lobby.setPhase('czar')
}

const czar = (id: string, title: string, czarIndex: number, answers = 1, run?: PreviewState['run']) =>
    game(id, 'Czar kiest', title, board(allPlayed(czarIndex, answers)), {
        run: async (ctx) => {
            enterCzarPhase()
            await run?.(ctx)
        },
    })

type ResultOptions = { czar: number; winner: number; answers?: number; rating?: boolean; autoPicked?: boolean }

const result = (id: string, title: string, options: ResultOptions, afterReveal?: PreviewState['run']) =>
    game(id, 'Uitslag van de ronde', title, (players) => ({ phase: 'czar', round: buildRound(allPlayed(options.czar, options.answers)(players)) }), {
        run: async (ctx) => {
            showCzarPick(playerId(options.winner), options)
            if (!afterReveal) return
            await ctx.skip(REVEAL_SECONDS)
            await afterReveal(ctx)
        },
    })

const audienceVotes = (czarIndex: number, down = 1) => ({ players }: PreviewContext) =>
    range(0, players).filter((index) => index !== czarIndex).forEach((index, i) => vote(index, i < down ? 'down' : 'up'))

const openStarting = () => {
    const lobby = useLobbyStore()
    lobby.setPhaseTimer('starting', 52_000, serverNow() + 52_000)
    lobby.setPhase('starting')
}

const selectCard = (index: number, lockMs: number) =>
    useLobbyStore().recordPlayerSelectedCard({
        playerId: playerId(index), cardCount: 1, sync: index === ME,
        selectionLockDurationMs: lockMs, selectionLockExpiresAt: serverNow() + lockMs,
    })

const OWN_TEXT = 'mijn zelfbedachte antwoord'

const LONG_TEXT = 'WWWWWWWWWW'.repeat(20)

const roundWithWrittenCards = (players: number, czarIndex: number) => {
    const round = buildRound(allPlayed(czarIndex)(players))
    const maxLength = useConnectionStore().rules?.limits.blankCardTextMaxLength
    round.playerSelectedCards.slice(0, 3).forEach((entry, i) => {
        entry.cards = [blankCard([OWN_TEXT, LONG_TEXT.slice(0, maxLength), 'een hele lange zin over niks '.repeat(9).slice(0, maxLength)][i])]
    })
    return round
}

const writeOnBlankCard = async ({ wait }: PreviewContext, text = '') => {
    await wait(0.5)
    document.querySelector<HTMLElement>('.card-unfilled')?.click()
    await wait(0.2)
    const input = document.querySelector<HTMLTextAreaElement>('form textarea')
    if (!input || !text) return
    input.value = text
    input.dispatchEvent(new Event('input'))
}

export const previewStates: PreviewState[] = [
    page('intro-splash', 'Opstarten', 'Intro van de maker', IntroSplash, { props: { isConnected: true } }),
    page('intro-connecting', 'Opstarten', 'Verbinden', IntroSplash, { props: { isConnecting: true, skipMakerIntro: true } }),
    page('intro-play', 'Opstarten', 'Speelknop', IntroSplash, { props: { isConnected: true, skipMakerIntro: true } }),
    page('intro-audio', 'Opstarten', 'Audio laden', IntroSplash, { props: { isConnected: true, skipMakerIntro: true, isPreloadingAudio: true, preloadProgress: 14, preloadTotal: 30 } }),
    page('loading', 'Opstarten', 'Laden', LoadingScreen),
    page('connection-error', 'Opstarten', 'Geen verbinding', ConnectionErrorPage),

    page('main', "Pagina's", 'Hoofdmenu', MainPage),
    page('join-code', "Pagina's", 'Hoofdmenu: code invoeren', MainPage, { run: () => useUiStore().openJoinLobby() }),
    page('settings', "Pagina's", 'Hoofdmenu: instellingen', MainPage, { run: () => useUiStore().openSettings() }),
    page('kicked', "Pagina's", 'Hoofdmenu: je bent verwijderd', MainPage, {
        run: () => { useUiStore().confirmAction({ title: t('kicked_title'), message: t('kicked_message'), confirmText: t('ok'), cancelText: t('close') }) },
    }),
    page('create-lobby', "Pagina's", 'Lobby maken', CreateLobbyPage),
    page('lobbies', "Pagina's", 'Openbare lobby\'s', PublicLobbiesPage),
    page('lobbies-empty', "Pagina's", 'Openbare lobby\'s: leeg', PublicLobbiesPage, { lobbyList: 'empty' }),
    page('lobbies-loading', "Pagina's", 'Openbare lobby\'s: laden', PublicLobbiesPage, { lobbyList: 'loading' }),
    page('join-name', "Pagina's", 'Meedoen: naam', JoinScreen, { inGameShell: true, props: { nameInput: '', errorMessage: '' } }),
    page('join-password', "Pagina's", 'Meedoen: naam en wachtwoord', JoinScreen, { inGameShell: true, props: { nameInput: 'Chiel', errorMessage: '', passwordRequired: true } }),
    page('join-error', "Pagina's", 'Meedoen: fout', JoinScreen, {
        inGameShell: true, props: { nameInput: 'Chiel', passwordInput: 'geheim', passwordRequired: true, get errorMessage() { return t('error_wrong_password') } },
    }),

    game('lobby-host', 'Lobby', 'Host', () => ({ phase: 'lobby' })),
    game('lobby-guest', 'Lobby', 'Gast', () => ({ phase: 'lobby', host: 1 })),
    game('lobby-alone', 'Lobby', 'Host, nog alleen', () => ({ phase: 'lobby' }), { players: 1 }),
    game('lobby-full', 'Lobby', 'Volle lobby (15)', () => ({ phase: 'lobby', settings: { maxPlayers: 15 } }), { players: 15 }),
    game('lobby-packs', 'Lobby', 'Packs gekozen', () => ({ phase: 'lobby', packs: resolvePacks().slice(0, 2).map((pack) => pack.id) })),
    game('lobby-pack-info', 'Lobby', 'Pack-info open', () => ({ phase: 'lobby' }), {
        run: () => document.querySelector<HTMLElement>('[data-pack-id] button')?.click(),
    }),
    game('lobby-password', 'Lobby', 'Met wachtwoord', () => ({ phase: 'lobby', settings: { visibility: 'password' } })),
    game('lobby-blank-cards', 'Lobby', 'Lege kaarten aan', () => ({ phase: 'lobby', settings: { blankCardsEnabled: true } })),
    game('lobby-czar-selection', 'Lobby', 'Czar kiezen aan', () => ({ phase: 'lobby', settings: { czarSelectionMode: 'round' } })),
    game('lobby-leave', 'Lobby', 'Lobby verlaten', () => ({ phase: 'lobby' }), { run: () => { void useLobbyStore().confirmLeave() } }),
    game('lobby-reconnecting', 'Lobby', 'Opnieuw verbinden', () => ({ phase: 'lobby' }), { run: () => { useConnectionStore().isReconnecting = true } }),

    game('starting', 'Starten', 'Ben je klaar?', () => ({ phase: 'lobby', ready: [1, 3] }), { run: openStarting }),
    game('starting-ready', 'Starten', 'Jij bent klaar', () => ({ phase: 'lobby', ready: [ME, 1, 3] }), { run: openStarting }),
    game('starting-timeout', 'Starten', 'Niet iedereen was op tijd', () => ({ phase: 'lobby', ready: [1] }), {
        run: async ({ wait }) => {
            openStarting()
            await wait(6)
            useLobbyStore().markPhaseTimeout()
        },
    }),
    game('intro', 'Starten', 'Game-intro', () => ({ phase: 'lobby', ready: range(0, 15) }), { run: () => useLobbyStore().setPhase('intro') }),

    game('czar-vote', 'Czar kiezen', 'Hele verloop: intro, loterij, stem en speel door', () => ({ phase: 'lobby' }), { finishesCzarVote: true, run: () => askCzarQuestion() }),
    game('czar-vote-voted', 'Czar kiezen', 'Jij hebt gestemd', () => ({ phase: 'lobby' }), {
        run: async ({ wait }) => {
            askCzarQuestion()
            await wait(CZAR_VOTE_OPEN_SECONDS + 0.8)
            recordCzarVotes({ 2: 1, 3: 1 })
            void useLobbyStore().voteForCzar(playerId(1))
        },
    }),
    game('czar-vote-tie', 'Czar kiezen', 'Gelijkspel, dan een nieuwe vraag', () => ({ phase: 'lobby' }), {
        run: async ({ wait }) => {
            askCzarQuestion()
            await wait(CZAR_VOTE_OPEN_SECONDS + 0.8)
            recordCzarVotes({ 0: 1, 1: 1, 2: 2, 3: 2, 4: 0 }, 'tie')
            await wait(5)
            askCzarQuestion(2)
        },
    }),
    game('czar-vote-decided', 'Czar kiezen', 'De czar is gekozen, dan het bord', () => ({ phase: 'lobby', settings: { czarSelectionMode: 'once' } }), {
        run: async ({ wait }) => {
            askCzarQuestion(1, false)
            await wait(1)
            recordCzarVotes({ 0: 1, 1: 1, 2: 1, 3: 2, 4: 0 }, 'decided')
            await wait(CZAR_RESULT_SECONDS)
            startRound(1)
        },
    }),
    game('czar-vote-full', 'Czar kiezen', 'Vraag met 15 spelers', () => ({ phase: 'lobby' }), { players: 15, run: () => askCzarQuestion() }),

    game('card-fill-hand', 'Kaart invullen', 'Lege kaart in je hand', board(() => ({ czar: 1 }), { blank: blankCard() })),
    game('card-fill-open', 'Kaart invullen', 'Invulvenster open', board(() => ({ czar: 1 }), { blank: blankCard() }), { run: (ctx) => writeOnBlankCard(ctx) }),
    game('card-fill-text', 'Kaart invullen', 'Tekst ingevuld', board(() => ({ czar: 1 }), { blank: blankCard() }), { run: (ctx) => writeOnBlankCard(ctx, OWN_TEXT) }),
    game('card-fill-max', 'Kaart invullen', 'Maximale lengte', board(() => ({ czar: 1 }), { blank: blankCard() }), {
        run: (ctx) => writeOnBlankCard(ctx, 'een veel te lange zin die maar door blijft gaan '.repeat(10).slice(0, useConnectionStore().rules?.limits.blankCardTextMaxLength)),
    }),
    game('card-fill-error', 'Kaart invullen', 'Opslaan mislukt', board(() => ({ czar: 1 }), { blank: blankCard() }), {
        cardFillFails: true,
        run: async (ctx) => {
            await writeOnBlankCard(ctx, OWN_TEXT)
            await ctx.wait(0.3)
            document.querySelector<HTMLFormElement>('form:has(textarea)')?.requestSubmit()
        },
    }),
    game('card-fill-saved', 'Kaart invullen', 'Opgeslagen in je hand', board(() => ({ czar: 1 }), { blank: blankCard(OWN_TEXT) })),
    game('card-fill-played', 'Kaart invullen', 'Op het bord, nog terug te pakken', (players) => {
        const round = buildRound({ czar: Math.min(1, players - 1), played: [ME] })
        round.playerSelectedCards[0].cards = [blankCard(OWN_TEXT)]
        return { phase: 'board', round, blank: blankCard(OWN_TEXT) }
    }, {
        run: async ({ wait }) => {
            await wait(0.2)
            selectCard(ME, 60_000)
        },
    }),
    game('card-fill-reveal', 'Kaart invullen', 'Czar kiest uit geschreven kaarten', (players) => ({ phase: 'board', round: roundWithWrittenCards(players, 0) }), { run: enterCzarPhase }),
    game('card-fill-result', 'Kaart invullen', 'Eindanimatie met geschreven kaart', (players) => ({ phase: 'czar', round: roundWithWrittenCards(players, 0) }), { run: () => showCzarPick(playerId(1)) }),

    game('board', 'Bord', 'Kaart kiezen', board(() => ({ czar: 1 }))),
    game('board-two-cards', 'Bord', 'Twee kaarten kiezen', board(() => ({ czar: 1, answers: 2 }))),
    game('board-new-round', 'Bord', 'Nieuwe ronde begint', board(() => ({ czar: 1 })), {
        run: async ({ wait }) => {
            await wait(0.5)
            useLobbyStore().markRoundStarted()
        },
    }),
    game('board-start', 'Bord', 'Gemaal vliegt binnen en print', () => ({ phase: 'lobby' }), {
        run: async ({ wait, skip }) => {
            useLobbyStore().setPhase('intro')
            await skip(18)
            await wait(3)
            startRound(1)
        },
    }),
    game('board-pending', 'Bord', 'Jouw kaart ligt, nog niet vast', board(() => ({ czar: 1, played: [ME] })), {
        run: async ({ wait }) => {
            await wait(0.2)
            selectCard(ME, 60_000)
        },
    }),
    game('board-locked', 'Bord', 'Jouw kaart ligt vast', board(() => ({ czar: 1, played: [ME], locked: [ME] }))),
    game('board-others-played', 'Bord', 'Anderen hebben gespeeld', board((players) => ({ czar: 1, played: range(3, players), locked: range(3, players) })), {
        run: async ({ players, wait }) => {
            if (players < 3) return
            await wait(0.8)
            selectCard(2, 60_000)
        },
    }),
    game('board-czar', 'Bord', 'Jij bent de czar', board((players) => ({ czar: ME, played: range(2, players), locked: range(2, players) }))),
    game('board-waiting', 'Bord', 'Later ingestapt', board((players) => ({ czar: 1, played: range(2, players), locked: range(2, players) }), { waiting: true })),
    game('board-no-points', 'Bord', 'Te weinig punten om te ruilen', board(() => ({ czar: 1 }), { myPoints: 0 })),
    game('board-low-time', 'Bord', 'Bijna geen tijd meer', board(() => ({ czar: 1 })), { run: () => startRoundTimer(10_000) }),
    game('board-timeout', 'Bord', 'Tijd is om', board((players) => ({ czar: 1, played: range(2, players), locked: range(2, players) })), {
        run: () => {
            useLobbyStore().setRoundTimer(60_000, serverNow())
            useLobbyStore().markRoundTimeout()
        },
    }),

    czar('czar', 'Jij kiest', ME),
    czar('czar-two-cards', 'Jij kiest uit sets van twee', ME, 2),
    czar('czar-watching', 'Je kijkt mee met de czar', 1, 1, async ({ wait }) => {
        await wait(9)
        for (let step = 0; ; step += 1) {
            useLobbyStore().recordCzarCursor({ playerId: playerId(1), x: 0.55 + 0.35 * Math.sin(step / 9), y: 0.45 + 0.25 * Math.cos(step / 13) })
            await wait(0.12)
        }
    }),

    result('result', 'Onthulling', { czar: 1, winner: 2 }),
    result('result-you-won', 'Onthulling: jouw kaart won', { czar: 1, winner: ME }),
    result('result-two-cards', 'Onthulling: twee kaarten', { czar: 1, winner: ME, answers: 2 }),
    result('result-rating', 'Beoordelen', { czar: 1, winner: ME }, () => {}),
    result('result-rating-voted', 'Beoordelen: jij hebt gestemd', { czar: 1, winner: ME }, () => vote(ME, 'up')),
    result('result-rating-czar', 'Beoordelen: jij bent de czar', { czar: ME, winner: 1 }, () => { vote(1, 'up'); vote(2, 'down') }),
    result('result-score', 'Scorebord: grappig', { czar: 1, winner: ME }, (ctx) => { audienceVotes(1)(ctx); resolveRating() }),
    result('result-score-lost', 'Scorebord: niet grappig', { czar: 1, winner: 2 }, (ctx) => { audienceVotes(1, ctx.players)(ctx); resolveRating() }),
    result('result-score-czar', 'Scorebord: jij bent de czar', { czar: ME, winner: 1 }, (ctx) => { audienceVotes(ME)(ctx); resolveRating() }),
    result('result-score-auto', 'Scorebord: czar was te laat', { czar: 1, winner: ME, rating: false, autoPicked: true }, () => {}),

    game('final', 'Eindstand', 'Host', () => ({ phase: 'results' })),
    game('final-guest', 'Eindstand', 'Gast', () => ({ phase: 'results', host: 1 })),
    game('final-two-players', 'Eindstand', 'Twee spelers', () => ({ phase: 'results' }), { players: 2 }),
]

export const previewGroups = [...new Set(previewStates.map((state) => state.group))]
    .map((title) => ({ title, states: previewStates.filter((state) => state.group === title) }))

export const findPreviewState = (id: unknown) => previewStates.find((state) => state.id === id) ?? null
