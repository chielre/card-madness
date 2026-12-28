import { phaseTimer } from '../utils/timers.js'
import { getCurrentRound, getRatingAudience, resolveCzarRating } from './gameService.js'
import type { Games } from '../types/Room.js'

/**
 * Time (ms) the client spends animating the chosen-card reveal before the
 * rating UI (thumbs + progress bar) appears. Kept in sync with the reveal
 * timeline in Results.vue so the audience's countdown starts when the bar
 * actually shows. See server/config/phaseDurations.ts for the same caveat.
 */
export const REVEAL_LEADIN_MS = 8100

export const startCzarRatingFlow = ({ io, games, lobbyId }: { io: any, games: Games, lobbyId: string }) => {
    const game = games.get(lobbyId)
    if (game?.phase !== 'czar-result' || !game.settings.czarRatingEnabled) return

    const round = getCurrentRound(game)
    const czarId = round?.cardSelector?.player
    if (!round?.cardSelector?.selectedCard || !('playerId' in round.cardSelector.selectedCard)) return
    if (!getRatingAudience(game, czarId).length) return

    const ratingMs = game.settings.czarRatingTimeMs
    const expiresAt = Date.now() + REVEAL_LEADIN_MS + ratingMs
    round.czarRating = { active: true, votes: {}, up: 0, down: 0, resolved: false, durationMs: ratingMs, expiresAt }

    io.to(lobbyId).emit('czar:rating-started', { durationMs: ratingMs, expiresAt, startsInMs: REVEAL_LEADIN_MS })

    phaseTimer.schedule({
        io,
        lobbyId,
        label: 'czar-rating',
        durationMs: REVEAL_LEADIN_MS + ratingMs,
        onTimeout: () => resolveCzarRatingAndBroadcast({ io, games, lobbyId }),
    })
}

export const resolveCzarRatingAndBroadcast = ({ io, games, lobbyId }: { io: any, games: Games, lobbyId: string }) => {
    phaseTimer.clear(lobbyId)

    const res = resolveCzarRating({ games, lobbyId })
    if ('error' in res || 'alreadyResolved' in res) return

    io.to(lobbyId).emit('czar:rating-result', {
        result: res.result,
        up: res.up,
        down: res.down,
        bonus: res.bonus,
        czarId: res.czarId,
    })
}
