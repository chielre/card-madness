import type { CzarSelectionMode, LobbySettings, LobbyVisibility } from '@/types/lobbySettings'

export type ServerRules = {
    settings: {
        defaults: LobbySettings
        options: {
            roundTimeMs: number[]
            czarPickTimeMs: number[]
            roundCount: number[]
            czarRatingTimeMs: number[]
            selectionLockTimeMs: number[]
            maxPlayers: number[]
            visibility: LobbyVisibility[]
            blankCardsPerPlayer: number[]
            czarSelectionMode: CzarSelectionMode[]
            czarVoteTimeMs: number[]
        }
    }
    limits: {
        nameMaxLength: number
        passwordMaxLength: number
        lobbyCodeLength: number
        blankCardTextMaxLength: number
    }
}

export type DevFeatures = {
    skipName: boolean
    phaseButtons: boolean
    spawnBots: boolean
}
