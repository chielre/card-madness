import type { WhiteCard } from './Cards.js'

export interface RoomPlayer {
    id: string
    name: string
    ready: boolean
    language: string
    white_cards: WhiteCard[]
    eligibleFromRound: number
    points: number
    pointsLost: number
    pointsLostThisRound: number
    isBot?: boolean
    deviceId?: string
}
