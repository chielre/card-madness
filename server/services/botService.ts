import { randomUUID } from 'node:crypto'
import { getCurrentRound, givePlayerHand, joinGame, pickRandomSet, recordCzarRatingVote, setReady, getTurnPlayers } from './gameService.js'
import { advanceTurn, completeCzarPick, submitSelection } from './phaseFlowService.js'
import { resolveCzarRatingAndBroadcast } from './czarRatingService.js'
import { emitPlayersUpdated } from '../io/emitters.js'
import { pickRandom } from '../utils/random.js'
import { safe } from '../utils/safe.js'
import { MAX_PLAYER_NAME_LENGTH } from '../config/player.js'
import type { Games, Room, RoundState } from '../types/Room.js'
import type { RoomPlayer } from '../types/Player.js'

const BOT_LOOP_INTERVAL_MS = 500
const BOT_LOCK_DELAY_MS = 1200
const BOT_NEXT_ROUND_MS = 14000          // no rating: reveal + scoreboard view
const BOT_POST_RATING_NEXT_MS = 7000     // after a rating resolves: scoreboard view
const BOT_VOTE_CHANCE_PER_TICK = 0.4
const BOT_UP_VOTE_CHANCE = 0.7

type Ctx = { io: any, games: Games, lobbyId: string }

const botLoops = new Map<string, ReturnType<typeof setInterval>>()
const botAdvance = new Map<string, { turn: number, timer: ReturnType<typeof setTimeout> }>()

export const resetBotState = (lobbyId: string) => {
    const pending = botAdvance.get(lobbyId)
    if (pending) clearTimeout(pending.timer)
    botAdvance.delete(lobbyId)
}

export const stopBotLoop = (lobbyId: string) => {
    const loop = botLoops.get(lobbyId)
    if (loop) clearInterval(loop)
    botLoops.delete(lobbyId)
    resetBotState(lobbyId)
}

export const stopAllBotLoops = () => [...botLoops.keys()].forEach(stopBotLoop)

const readyBots = ({ io, games, lobbyId }: Ctx, game: Room, bots: RoomPlayer[]) => {
    const unready = bots.filter((bot) => !bot.ready)
    unready.forEach((bot) => setReady({ games, lobbyId, playerId: bot.id, ready: true }))
    if (unready.length) emitPlayersUpdated(io, game)
}

const playBotSets = (ctx: Ctx, game: Room, round: RoundState, bots: RoomPlayer[]) => {
    const playedIds = new Set((round.playerSelectedCards ?? []).map((e) => e.playerId))
    const turnPlayerIds = new Set(getTurnPlayers(game).map((p) => p.id))
    for (const bot of bots) {
        if (!turnPlayerIds.has(bot.id) || playedIds.has(bot.id)) continue
        const cards = pickRandomSet(game, bot)
        if (cards.length) submitSelection({ ...ctx, playerId: bot.id, cards, lockMs: BOT_LOCK_DELAY_MS })
        if (game.phase !== 'board') return
    }
}

const castBotRatingVotes = ({ io, games, lobbyId }: Ctx, round: RoundState, bots: RoomPlayer[]) => {
    const rating = round.czarRating
    if (Date.now() < (rating.expiresAt ?? 0) - (rating.durationMs ?? 0)) return

    for (const bot of bots) {
        if (bot.id === round.cardSelector?.player || rating.votes?.[bot.id]) continue
        if (Math.random() >= BOT_VOTE_CHANCE_PER_TICK) continue

        const vote = Math.random() < BOT_UP_VOTE_CHANCE ? 'up' : 'down'
        const res = recordCzarRatingVote({ games, lobbyId, playerId: bot.id, vote })
        if ('error' in res) continue
        io.to(lobbyId).emit('czar:rating-voted', { playerId: bot.id, vote, up: res.up, down: res.down })
        if (res.allVoted) return resolveCzarRatingAndBroadcast({ io, games, lobbyId })
    }
}

const scheduleBotAdvance = (ctx: Ctx, game: Room, czarBot: RoomPlayer, round: RoundState) => {
    if (botAdvance.get(ctx.lobbyId)?.turn === game.currentRound) return
    const delay = round.czarRating ? BOT_POST_RATING_NEXT_MS : BOT_NEXT_ROUND_MS
    const timer = setTimeout(safe('bot-advance', () => {
        botAdvance.delete(ctx.lobbyId)
        advanceTurn({ ...ctx, playerId: czarBot.id })
    }), delay)
    botAdvance.set(ctx.lobbyId, { turn: game.currentRound, timer })
}

const tickBotLobby = (ctx: Ctx) => {
    const game = ctx.games.get(ctx.lobbyId)
    const bots = (game?.players ?? []).filter((p) => p.isBot)
    if (!game || !bots.length) return false

    if (game.phase === 'lobby' || game.phase === 'starting') {
        readyBots(ctx, game, bots)
        return true
    }

    const round = getCurrentRound(game)
    if (!round) return true
    const czarBot = bots.find((bot) => bot.id === round.cardSelector?.player)

    if (game.phase === 'board') {
        playBotSets(ctx, game, round, bots)
    } else if (game.phase === 'czar' && czarBot && !('playerId' in (round.cardSelector.selectedCard ?? {}))) {
        const entry = pickRandom(round.playerSelectedCards ?? [])
        if (entry) completeCzarPick({ ...ctx, playerId: czarBot.id, entry })
    } else if (game.phase === 'czar-result') {
        if (round.czarRating?.active && !round.czarRating.resolved) castBotRatingVotes(ctx, round, bots)
        else if (czarBot) scheduleBotAdvance(ctx, game, czarBot, round)
    }
    return true
}

export const ensureBotLoop = (ctx: Ctx) => {
    if (botLoops.has(ctx.lobbyId)) return
    const timer = setInterval(safe('bot-loop', () => {
        if (!tickBotLobby(ctx)) stopBotLoop(ctx.lobbyId)
    }), BOT_LOOP_INTERVAL_MS)
    botLoops.set(ctx.lobbyId, timer)
}

export const spawnBotPlayer = ({ games, lobbyId, name }: { games: Games, lobbyId: string, name?: string }) => {
    const game = games.get(lobbyId)
    if (!game) return { error: 'not_found' }

    const botId = `bot-${randomUUID().slice(0, 8)}`
    const botName = (name || `Bot ${game.players.length + 1}`).slice(0, MAX_PLAYER_NAME_LENGTH)
    const joined = joinGame({ games, lobbyId, player: { id: botId, name: botName, ready: true, language: game.language, isBot: true } })
    if ('error' in joined) return joined

    if (!['lobby', 'starting'].includes(game.phase)) givePlayerHand({ games, lobbyId, playerId: botId })
    return { game, player: joined.player }
}
