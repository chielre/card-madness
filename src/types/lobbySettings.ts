export type LobbyVisibility = "public" | "password" | "private"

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
}

export type LobbySettingsInput = Partial<LobbySettings> | null | undefined
