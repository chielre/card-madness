export type LobbyVisibility = "public" | "password" | "private"

export type CzarSelectionMode = "off" | "once" | "round" | "always"

export type LobbySettings = {
  keepLobbyOpen: boolean
  roundTimeMs: number
  czarPickTimeMs: number
  roundCount: number
  cardSwapEnabled: boolean
  czarRatingEnabled: boolean
  czarRatingTimeMs: number
  selectionLockTimeMs: number
  visibility: LobbyVisibility
  maxPlayers: number
  blankCardsEnabled: boolean
  blankCardsPerPlayer: number
  czarSelectionMode: CzarSelectionMode
  czarVoteTimeMs: number
}

export type LobbySettingsInput = Partial<LobbySettings> | null | undefined
