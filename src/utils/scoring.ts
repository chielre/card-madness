import type { PointsConfig } from '@/store/LobbyStore'

export type RoundScoringInput = {
    winnerId: string | null
    czarId: string | null
    autoPicked?: boolean
    ratingResolved: boolean
    ratingBonus: number
    points: Pick<PointsConfig, 'czarPicked' | 'czarSelect'>
}

export function getRoundPointDelta(playerId: string, input: RoundScoringInput): number {
    let delta = 0
    if (input.winnerId && playerId === input.winnerId) delta += input.points.czarPicked
    if (!input.autoPicked && input.czarId && playerId === input.czarId) {
        delta += input.points.czarSelect
        if (input.ratingResolved) delta += input.ratingBonus
    }
    return delta
}
