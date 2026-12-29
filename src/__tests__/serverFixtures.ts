import type { DevFeatures, ServerRules } from '@/types/serverRules'
import type { LobbySettings } from '@/types/lobbySettings'
import type { PointsConfig } from '@/store/LobbyStore'

export const SETTINGS: LobbySettings = {
    keepLobbyOpen: true, roundTimeMs: 60_000, czarPickTimeMs: 60_000, roundCount: 2, cardSwapEnabled: true,
    czarRatingEnabled: true, czarRatingTimeMs: 30_000, selectionLockTimeMs: 10_000, visibility: 'private', maxPlayers: 10,
    blankCardsEnabled: false, blankCardsPerPlayer: 2,
    czarSelectionMode: 'off', czarVoteTimeMs: 30_000,
}

export const POINTS: PointsConfig = { czarPicked: 5, czarSelect: 1, cardSwapCost: 1, czarRatingBonus: 2 }

export const RULES: ServerRules = {
    settings: {
        defaults: SETTINGS,
        options: {
            roundTimeMs: [40_000, 60_000], czarPickTimeMs: [40_000, 60_000], roundCount: [1, 2, 3], czarRatingTimeMs: [10_000, 30_000],
            selectionLockTimeMs: [5_000, 10_000], maxPlayers: [3, 10], visibility: ['public', 'password', 'private'],
            blankCardsPerPlayer: [1, 2, 3],
            czarSelectionMode: ['off', 'once', 'round', 'always'], czarVoteTimeMs: [15_000, 30_000],
        },
    },
    limits: { nameMaxLength: 25, passwordMaxLength: 64, lobbyCodeLength: 5, blankCardTextMaxLength: 80 },
}

export const DEV: DevFeatures = { skipName: false, phaseButtons: true, spawnBots: true }
