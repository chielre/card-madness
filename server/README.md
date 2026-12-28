# Card Madness – Server

The game server for **Card Madness**, a mad HTML5 multiplayer card game based on Cards Against Humanity. It's a small **Node.js + TypeScript** app that speaks **Socket.IO**, keeps every lobby in memory and runs the whole game: dealing cards, timers, phases, scoring and the czar rating.

The server is the single source of truth. The Vue client (repo root, `src/`) only sends what a player wants to do and renders whatever the server broadcasts back.

> [!NOTE]
> There is no database. Restarting the server drops every lobby.

## Requirements

- [Node.js](https://nodejs.org/) 20 + npm
- The client dependencies installed in the repo root (`npm install` there). The pack download script in `../scripts/` uses them.
- Card packs in `../packs/` (see [Install packs](../readme.md#install-packs)). Without packs a game can't deal cards.

## Installation

```BASH
cd card-madness/server
npm install
```

## Running the server

Run every command from **inside `server/`**. The server finds its config through relative paths (`../.env`, `../scripts`).

```BASH
npm run start
```

`npm run start` does three things:

1. `prestart` runs `npm install` and `npm run ts:build` (cleans `dist/`, then `tsc -p tsconfig.json`)
2. `start` runs `node dist/server.js`
3. On an interactive terminal, a small live dashboard (sockets, lobbies, uptime) replaces the normal output. When stdout is not a terminal (log file, Docker) it prints one start line instead.

By default the server listens on `ws://127.0.0.1:3001`. `Ctrl+C` / `SIGTERM` shut it down cleanly.

| Script | What it does |
|--------|--------------|
| `npm run ts:build` | Clean `dist/` and compile TypeScript to it |
| `npm run start` | Install, build and start (see above) |
| `npm test` | Build, then run the test suite (see below) |
| `npx tsc --noEmit -p tsconfig.json` | Type-check only |
| `node dist/server.js` | Start an already built server (no install, no build) |

There's no watch mode and no linter. After a change, rebuild and restart.

## Tests

```BASH
npm test                 # build + all tests (~30 s)
SLOW=1 npm test          # also the bot scenario (two full games played by bots, ~40 s more)
```

The tests use Node's built-in `node:test` and `socket.io-client` (dev dependency). They start the **compiled** server (`dist/server.js`) as a child process on a free port with a small fixture pack (`test/fixtures/packs/test_pack`), so they don't need the real packs, the network or the root `.env` values that matter (port, stage, packs, origins are set by the test).

| File | Covers |
|------|--------|
| `test/smoke.test.mjs` | One full game: create, join, settings, packs, start, ready, play, lock, czar pick, rating, czar timeout, results, back to lobby, leave, bot-only lobby cleanup |
| `test/robustness.test.mjs` | Malformed payloads (no crash), validation, host/member checks, no hidden-card leaks, CORS, caps, rate limits, czar leaving, failed start |
| `test/unit.test.mjs` | Pure functions from `dist/`: settings, phase transitions, turn planning, dealing, card rules, rating, swap, czar scoring |
| `test/helpers.mjs` | `startServer`, `client`, `ack`, `waitFor`, `startTwoPlayerGame`, … |

## Configuration

The server reads the **shared `.env` in the repo root** (`dotenv.config({ path: "../.env" })`). Copy `.env.example` to `.env` in the root and adjust it.

| Variable | Default | Used for |
|----------|---------|----------|
| `SERVER_WS_PORT` | `3001` | Socket.IO port |
| `SERVER_WS_HOST` | `127.0.0.1` | Bind address. Use `0.0.0.0` in Docker or on a public host |
| `SERVER_WS_ORIGINS` | dev: `http://localhost:*`, `http://127.0.0.1:*`; otherwise **none** | Comma-separated browser origins allowed to connect. Exact match; `*` is only allowed as the port (`http://localhost:*`). When it's unset outside development, every browser origin is refused and a warning is logged, so **set it in production** (e.g. `https://chielre.github.io`). Clients without an `Origin` header (scripts, tests) are always allowed. The old name `WS_ORIGINS` still works |
| `STAGE` | – | `development` turns on dev-only events (`dev:spawn-bot`), the debug `room:phase-set` jumps to `board`/`czar`, `DEV_SKIP_INTRO` and the localhost CORS default |
| `DEV_SKIP_INTRO` | `0` | With `STAGE=development`: skip the intro phase and go straight to the first turn |
| `PACKS_DIR` | `packs` | Pack folder, relative to the repo root or absolute |
| `COMMUNITY_PACKS_UPDATE_ON_SERVER_START` | `0` | Run `scripts/install-packs.mjs` before the server starts |
| `COMMUNITY_PACKS_*` (others) | see `.env.example` | Filters for the pack download script (NSFW, only `cm_*`, deprecated, clean dir) |
| `METRICS_ENABLED` | `0` | Start a Prometheus endpoint |
| `METRICS_HOST` / `METRICS_PORT` | `127.0.0.1` / `9100` | Where `/metrics` is served |
| `CONSOLE_INTERVAL` | `1000` | Dashboard refresh in ms (only on a terminal) |
| `ADMIN_TOKEN` | empty | Token for the admin panel (`/admin` page, Socket.IO namespace `/admin`). Empty or shorter than 16 characters = admin disabled. Use a long random string, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

Hard limits live in `config/limits.ts`: 2000 lobbies, 20 events/s per socket (burst 40), 60 czar-cursor updates/s, 1 password attempt/s per socket (burst 5), at most 100 lobbies in `room:list`. A socket is in one lobby at a time. Players per lobby is the `maxPlayers` lobby setting (3–15, default 10).

## Lobby visibility

The `visibility` lobby setting is `private` (default), `public` or `password`:

- `private`: only joinable with the link or code, never listed.
- `public`: listed in `room:list`, anyone may join (only `maxPlayers` applies).
- `password`: listed, joining needs the host's password (also via link/code). The host sends it with `room:settings-update` (`password` next to `settings`); the server stores only a scrypt hash on the lobby and never sends it back. Switching away from `password` drops the hash. Setting `password` without a password gives `password_required`.

## Card packs

Packs live in `../packs/<pack-id>/`:

```
packs/
└── cm_base/
    ├── pack.json        # metadata: name, nsfw, language.fallback, language.supported_languages, ...
    └── cards/
        ├── en.json      # { "black": [...], "white": [...] }  (card_id = array index)
        └── nl.json
```

- Packs and cards are read **once** and cached (`utils/packs.ts`, `utils/cards.ts`). Restart the server after adding or updating packs.
- Cards are loaded in the lobby's language (the host's language, `en` or `nl`; anything else becomes `nl`). If a pack doesn't have it, the server uses the pack's `language.fallback`, then `nl`.
- Black cards can contain `:answer` slots (max 3) and `:name` placeholders. Players play one white card per `:answer`.
- If the host selects no packs, every installed pack is used. If there are no playable packs at all, the start fails and the lobby goes back to `lobby` (`room:start-failed`).
- Hands of 5: no two hands share a card at the same time, but played cards can be dealt again later. Black cards are unique per game.
- The official community packs are **non-commercial** and are not part of this repo. `packs/` is git-ignored.

## Architecture

```
server/
├── server.ts              # entry: .env, CORS, Socket.IO, metrics, console, graceful shutdown
├── console.ts             # live terminal dashboard (TTY only)
├── io/                    # Socket.IO entry points: validate → call a service → emit → ack
│   ├── registerHandlers.ts    # wires all handlers + disconnect
│   ├── safeHandler.ts         # `on(event, handler)`: payload/ack normalising, rate limit, try/catch
│   ├── validate.ts            # payload guards (lobby id, cards, names, packs, phases, …)
│   ├── room.handlers.ts       # create / join / exists / state / leave / kick / settings / phase-set
│   ├── player.handlers.ts     # ready, language, play / unplay / swap cards, lock boost, czar cursor
│   ├── round.handlers.ts      # czar pick, rating vote, next turn
│   ├── packs.handlers.ts      # pack selection (host)
│   ├── dev.handlers.ts        # dev-only: spawn bots
│   └── emitters.ts            # public views (no hidden cards), lobby snapshot, shared emits
├── services/
│   ├── gameService.ts         # game rules: state changes only, no emits/timers
│   ├── phaseService.ts        # transitionPhase(): the only way to change phase
│   ├── phaseFlowService.ts    # turn orchestration: start, turns, czar pick, selections, timers
│   ├── lobbyService.ts        # removing players (leave/kick/disconnect) + keeping the game going
│   ├── czarRatingService.ts   # audience thumbs up/down after a czar pick
│   ├── botService.ts          # bot players (dev)
│   ├── PackService.ts         # pack update on start
│   └── socketRoomService.ts   # socket ↔ lobby bookkeeping
├── state/store.ts         # in-memory Maps: games, socketRooms, phase/round/selection-lock timers
├── config/                # points, lobby settings, phase durations, player (lock boost, names), cards (hand size, languages), limits, paths
├── types/                 # Room, Player, Cards, Pack, Timers
├── utils/                 # pack/card loading, timers, selection-lock timers, origins (CORS), env, random, safe, metrics
└── test/                  # node:test suites + fixture pack
```

### Hidden information

Hands and played cards are secret until the czar phase. Other players get `handSize` instead of `white_cards`, and during `board` the played sets are `{ playerId, locked, cardCount }` without `cards`. Individual rating votes are only sent as `czar:rating-voted` events, never as a list.

### Game flow

```
lobby → starting → intro → board → czar → czar-result ─┬→ board   (next turn)
                                                         └→ results → lobby
```

1. **lobby** – Players join with a 5-digit code. The host picks packs and settings.
2. **starting** – The host starts the game (needs 2+ players). Everyone has 52 seconds to ready up, otherwise the lobby resets.
3. **intro** – Hands of 5 white cards are dealt and the intro animation plays (27 s).
4. **board** – A black card is drawn. Everyone except the czar plays a set of white cards. Each pick locks after a short delay. The phase ends when everyone has played, or when the round timer runs out.
5. **czar** – The czar sees the played sets in random order and picks a winner (winner +5, czar +1). If the czar runs out of time (or left), a set is picked at random: the winner still gets +5, the czar nothing, and there's no rating.
6. **czar-result** – The pick is revealed. If czar rating is on, the other players vote thumbs up/down. A majority up gives the czar +2. The czar presses "next round" (if the czar left, the next turn starts by itself).
7. **results** – After `roundCount` game rounds (every player has been czar once per game round) the final scores show. The host can go back to the lobby.

If fewer than 2 players (bots count) are left during a game, the game stops and everyone is back in the **lobby** with points and hands reset (during `starting` the countdown is cancelled).

## Socket events

All payloads are objects that include `lobbyId` (a 5-digit string). Events with an ack reply `{ ok: true, ... }` or `{ error: '<code>' }`. Every event can also answer `invalid_payload`, `rate_limited` (more than 20 events/s per socket) or `internal_error`.

### Client → server

| Event | Payload | Ack |
|-------|---------|-----|
| `room:create` | `{ hostName, language, settings?, password? }` (leaves any other lobby; `password` is needed for `visibility: 'password'`, otherwise the lobby becomes `private`) | `{ lobbyId, phase, host, selectedPacks, settings }` |
| `room:join` | `{ lobbyId, name, language, password? }` (`password_required` / `wrong_password` for password lobbies, `lobby_full` at `maxPlayers`) | full state snapshot (`players` without other hands, `myCards`/`hand`, `config.points`) |
| `room:exists` | `{ lobbyId }` | `{ ok, phase, joinable, keepLobbyOpen, playerCount, maxPlayers, passwordRequired }` (for the Join page) |
| `room:list` | `{}` | `{ lobbies: [{ lobbyId, visibility, phase, started, joinable, playerCount, maxPlayers, packs, language }] }`: public and password lobbies, not started first, no player names |
| `room:state` | `{ lobbyId }` (members only) | full state snapshot |
| `room:leave` | `{ lobbyId }` | `{ ok }` |
| `room:kick` | `{ lobbyId, playerId }` (host only) | `{ ok }` |
| `room:settings-update` | `{ lobbyId, settings, password? }` (host, lobby phase; `password_required`, `password_too_long`) | `{ ok, settings }` |
| `room:phase-set` | `{ lobbyId, phase, durationMs?, nextPhase? }` (host; `board`/`czar` only with `STAGE=development`) | full state snapshot |
| `packs:update` | `{ lobbyId, packs: string[] }` (host, lobby phase, installed packs) | `{ ok, packs }` |
| `player:ready` | `{ lobbyId, ready }` (lobby/starting only) | `{ ok }` |
| `player:language` | `{ lobbyId, language }` | `{ ok }` |
| `player:card-selected` | `{ lobbyId, cards: WhiteCard[] }` | `{ ok }` |
| `player:card-unselected` | `{ lobbyId }` | `{ ok }` |
| `player:card-swap` | `{ lobbyId, card }` (costs 1 point) | `{ ok }` |
| `player:card-lock-boost` | `{ lobbyId, playerId }` | `{ ok, locked? }` |
| `czar:cursor-update` | `{ lobbyId, x, y, visible }` (0..1) | `{ ok }` |
| `czar:card-selected` | `{ lobbyId, entry: { playerId } }` | `{ ok }` |
| `czar:rating-vote` | `{ lobbyId, vote: 'up' \| 'down' }` | `{ ok }` |
| `round:next` | `{ lobbyId }` (czar only) | `{ ok, round }` or `{ ok, phase: 'results' }` |
| `dev:spawn-bot` | `{ lobbyId, name? }` (host, `STAGE=development`) | `{ ok, player }` |

### Server → client

| Event | Payload |
|-------|---------|
| `room:player-joined` | public player `{ id, name, ready, language, points, pointsLost, pointsLostThisRound, eligibleFromRound, isBot, handSize }` |
| `room:player-left` | `{ id, players }` (per player: only your own entry has `white_cards`) |
| `room:players-changed` | `{ players }` (per player: only your own entry has `white_cards`) |
| `room:host-changed` | `{ hostId }` |
| `room:kicked` | `{ lobbyId }` (only to the kicked player; also sent when the admin kicks) |
| `room:closed` | `{ lobbyId }` (the admin closed the lobby; everyone is removed) |
| `room:settings-updated` | `{ settings }` |
| `room:phase-changed` | `{ phase }` |
| `room:phase-timer` | `{ phase, durationMs, expiresAt }` |
| `room:phase-timeout` | `{ phase }` |
| `room:start-failed` | `{ error }` (everyone was ready but the game couldn't be prepared; back to `lobby`) |
| `room:player-cards-updated` | `{ cards }` (only to that player) |
| `packs:updated` | `{ packs }` (to everyone, sender included) |
| `board:round-updated` | `{ currentRound, roundNumber, gameRound }` (`currentRound: null` when back in the lobby) |
| `board:round-started` | `{ currentRound, roundNumber, gameRound, durationMs, expiresAt }` |
| `board:round-timeout` | `{ round }` |
| `board:player-card-selected` | `{ playerId, selectionLockDurationMs, selectionLockExpiresAt, sync? }` |
| `board:player-card-unselected` | `{ playerId }` |
| `board:player-card-locked` | `{ playerId }` |
| `board:player-card-lock-boost` | `{ playerId, selectionLockDurationMs, selectionLockExpiresAt }` |
| `player:card-swapped` | `{ playerId }` |
| `czar:cursor-update` | `{ playerId, x, y, visible }` |
| `czar:rating-started` | `{ durationMs, expiresAt, startsInMs }` |
| `czar:rating-voted` | `{ playerId, vote, up, down }` |
| `czar:rating-result` | `{ result: 'win' \| 'lose' \| 'tie', up, down, bonus, czarId }` |

## Admin panel

Set `ADMIN_TOKEN` (≥ 16 characters) and open `/admin` in the client. The token is entered once and kept in the browser's localStorage ("Forget token" removes it). The client connects to the Socket.IO namespace `/admin` with `auth: { token }`; the server compares it timing-safe and refuses any other token (or every token when admin is disabled) with the same `unauthorized` connect error. The normal CORS origin check applies too.

| Event (namespace `/admin`) | Payload | Ack |
|-------|---------|-----|
| `admin:overview` | `{}` | `{ lobbies: [{ lobbyId, phase, visibility, maxPlayers, host, createdAt, packs, players: [{ id, name, isBot, points }] }], sockets: [{ id, lobbies, connectedAt, transport, address }], stats: { startedAt, uptimeS, node, pid, memory, lobbyCount, socketCount, gcAvailable } }` |
| `admin:lobby-create` | `{ settings?, password? }` | `{ ok, lobby }`: a lobby without players; the first human who joins becomes host. It stays until it is closed or its last human leaves |
| `admin:lobby-close` | `{ lobbyId }` | `{ ok }`, players get `room:closed` |
| `admin:player-kick` | `{ lobbyId, playerId }` | `{ ok }`, the player gets `room:kicked` |
| `admin:cache-clear` | `{}` | `{ ok }`: clears the pack metadata and card caches (`utils/packs.ts`, `utils/cards.ts`) |
| `admin:gc` | `{}` | `{ ok, before, after }`, or `{ error: 'gc_unavailable' }` unless the server runs with `node --expose-gc dist/server.js` |
| `admin:restart` | `{}` | `{ ok, exitCode: 75 }`, then a graceful shutdown (timers and bots stopped, sockets closed) and `process.exit(75)` |

**Restart needs a process manager.** The server does not start itself again: it exits with code 75 and something has to restart it, e.g. pm2 (`pm2 start dist/server.js`), systemd with `Restart=on-failure` (or `always`), or Docker with `restart: unless-stopped`. Without one, "restart" just stops the server. All lobbies are in memory and are lost on a restart.

## Monitoring

With `METRICS_ENABLED=1` the server starts a second HTTP server on `METRICS_HOST:METRICS_PORT` with a Prometheus endpoint at `/metrics`:

- `card_madness_lobbies_total` – active lobbies
- `card_madness_sockets_total` – connected sockets

## Docker

A local (git-ignored) `docker/` folder contains a `docker-compose.yml` with:

- `server` – `node:20`, runs `npm ci && npm run start` in `server/`, publishes port `3001`
- `prometheus` – scrapes `server:9100/metrics` (config in `docker/monitoring/prometheus.yml`), port `9090`
- `grafana` – port `3000`, admin login from `docker/.env` (`GF_ADMIN_USER` / `GF_ADMIN_PASSWORD`)
- `workspace` – an idle Node container with the repo mounted

```BASH
docker compose -f docker/docker-compose.yml up
```

Inside a container, set `SERVER_WS_HOST=0.0.0.0` (and `METRICS_ENABLED=1`, `METRICS_HOST=0.0.0.0` for Prometheus). Otherwise the server only listens inside its own container.
