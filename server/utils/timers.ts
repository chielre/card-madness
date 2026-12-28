import { roundTimers, phaseTimers, selectionLockTimers } from '../state/store.js'
import { clearSelectionLockTimers } from './selectionLockTimers.js'
import { safe } from './safe.js'

type TimerStore = Map<string, { timer: ReturnType<typeof setTimeout>, durationMs: number, expiresAt: number, [key: string]: unknown }>

const createTimerSlot = (store: TimerStore, timeoutEvent: string, key: string) => {
    const clear = (lobbyId: string) => {
        const existing = store.get(lobbyId)
        if (existing?.timer) clearTimeout(existing.timer)
        store.delete(lobbyId)
    }

    const schedule = ({ io, lobbyId, label, durationMs, onTimeout }: {
        io: any
        lobbyId: string
        label: any
        durationMs: number
        onTimeout?: () => unknown
    }) => {
        clear(lobbyId)
        if (!(Number(durationMs) > 0)) return null

        const expiresAt = Date.now() + durationMs
        const timer = setTimeout(safe(timeoutEvent, () => {
            if (store.get(lobbyId)?.timer === timer) store.delete(lobbyId)
            io.to(lobbyId).emit(timeoutEvent, { [key]: label })
            return onTimeout?.()
        }), durationMs)

        store.set(lobbyId, { timer, [key]: label, durationMs, expiresAt })
        return { durationMs, expiresAt }
    }

    return { schedule, clear }
}

export const phaseTimer = createTimerSlot(phaseTimers as TimerStore, 'room:phase-timeout', 'phase')
export const roundTimer = createTimerSlot(roundTimers as TimerStore, 'board:round-timeout', 'round')

export const clearLobbyTimers = (lobbyId: string) => {
    phaseTimer.clear(lobbyId)
    roundTimer.clear(lobbyId)
    clearSelectionLockTimers(lobbyId)
}

export const clearAllTimers = () => {
    for (const lobbyId of new Set([...phaseTimers.keys(), ...roundTimers.keys(), ...selectionLockTimers.keys()])) {
        clearLobbyTimers(lobbyId)
    }
}
