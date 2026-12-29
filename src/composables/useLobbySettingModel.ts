import { computed } from 'vue'
import { useLobbyStore } from '@/store/LobbyStore'
import type { LobbySettings } from '@/types/lobbySettings'

type BoolKey = { [K in keyof LobbySettings]: LobbySettings[K] extends boolean ? K : never }[keyof LobbySettings]
type NumberKey = { [K in keyof LobbySettings]: LobbySettings[K] extends number ? K : never }[keyof LobbySettings]

export function useLobbySettingModel() {
    const lobby = useLobbyStore()
    const canEditSettings = computed(() => lobby.isHost && lobby.phase === 'lobby')

    const applyLobbySettings = async (partial: Partial<LobbySettings>) => {
        if (!canEditSettings.value || !lobby.lobbyId) return
        await lobby.resyncOnError(lobby.updateLobbySettings(lobby.lobbyId, partial))
    }

    const toggleModel = (key: BoolKey) => computed<'on' | 'off'>({
        get: () => (lobby.settings[key] ? 'on' : 'off'),
        set: (value) => {
            void applyLobbySettings({ [key]: value === 'on' })
        },
    })

    const numberModel = (key: NumberKey) => computed<number>({
        get: () => lobby.settings[key],
        set: (value) => {
            const next = Number(value)
            if (!Number.isFinite(next)) return
            void applyLobbySettings({ [key]: Math.round(next) })
        },
    })

    return { canEditSettings, applyLobbySettings, toggleModel, numberModel }
}

export type SelectOption = { value: number; label: string }

const formatSeconds = (ms: number) => `${Math.round(ms / 1000)}s`

export const buildNumberOptions = (values: number[] = []): SelectOption[] =>
    values.map((value) => ({ value, label: `${value}` }))

export const buildTimeOptions = (valuesMs: number[] = []): SelectOption[] =>
    valuesMs.map((value) => ({ value, label: formatSeconds(value) }))
