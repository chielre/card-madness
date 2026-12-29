# AGENTS.md

Guidance for AI coding agents working in this repository. Read this before making changes.

## What this is

**Card Madness** — a browser-based multiplayer card game in the style of *Cards Against Humanity*.
A host opens a lobby (5-digit code), players join, and rounds cycle through a card-czar picking a winning answer.

The game has **two deployable parts, each in its own repository**:

- **Client** — this repo: Vue 3 SPA (`src/`), built with Vite, deployed to GitHub Pages.
- **Server** — [`chielre/card-madness-server`](https://github.com/chielre/card-madness-server): Node.js + TypeScript WebSocket server, holds all game state in memory and drives the game flow over Socket.IO. Its AGENTS.md explains the server layers, phases and turns. Paths marked *(server repo)* below are in there; clone it next to this folder.

The **card content (packs) lives in a separate repository** ([`chielre/card-madness-packs`](https://github.com/chielre/card-madness-packs)) for licensing reasons:
- This code is **MIT** (see [LICENSE](LICENSE)).
- The community packs are **CC BY-NC-SA 4.0 — non-commercial** (see `packs/LICENSE` in the server repo after install).

The packs are installed **only on the server**; the client downloads what it needs from there. Do not commit pack content into this repo, and keep code and tests MIT-clean (no copied card text).

## Layout

```
.
├── src/                     # Vue 3 client
│   ├── pages/               # routed views (Main, CreateLobby, Lobby, Join, Dev, ConnectionError)
│   ├── components/          # game/, modals/, screens/, ui/ (shared UI library + icons.ts registry, typography classes in styles/base.css, previewed at /dev/ui in development)
│   ├── store/               # Pinia stores: LobbyStore, ConnectionStore, AudioStore, UiStore
│   ├── ws/socket.ts         # singleton socket.io-client connection
│   ├── utils/packs.ts       # the pack list of the server (session:hello) with full links
│   ├── utils/cards.ts       # download the card texts, resolve black/white cards + :name / :answer templating
│   ├── types/lobbySettings.ts
│   ├── router/index.ts
│   ├── i18n.ts, locales/    # vue-i18n (en, nl)
│   └── assets/              # audio, images, packs (card art)
├── scripts/                 # check-socket-contract.mjs
└── .env / .env.example      # client config (the server has its own)
```

## Build & run

All commands run with **Node 22** and **npm**. Tested in **Git Bash** on Windows (other shells may work).

From the repo root:
```bash
npm install
npm run dev        # vite dev server
npm run build      # vite build → dist/
npm test           # vitest
npm run check:contract  # compare socket events with ../card-madness-server (or SERVER_REPO_DIR)
```

To play you also need a running server: see AGENTS.md in the server repo.

## Configuration

`.env` in the repo root (see [.env.example](.env.example)) is read via Vite `loadEnv`: only the keys explicitly listed in `vite.config.ts` `define`, plus `VITE_*`.

Key vars: `VITE_WS_SERVER_URL` (address of the server) , `SKIP_MAKER_INTRO` and `DEV_SKIP_MUSIC_PRELOAD` (what this browser shows and loads). `STAGE=development` adds the `/dev` pages. Debug flags that change the game are in the server's `.env`. The server must allow the client's origin (`SERVER_WS_ORIGINS` in the server's `.env`).

## Architecture: the big picture

**The server is the single source of truth; the client is a mirror + a renderer.** All game state lives on the server, keyed by the 5-digit lobby code. Clients never decide game outcomes; they send intents and render whatever the server broadcasts back. When in doubt about where logic belongs: **rules and scoring go on the server, animation and presentation go on the client.**

### Hard rule: the server decides, the UI informs and listens

This applies to the code **and** to `.env`:

- **No game values in the client**: no defaults, limits, option lists, point values, scoring or phase order. They come from the server: `session:hello` → `ConnectionStore.rules` / `ConnectionStore.dev`, and the state snapshot → `LobbyStore`.
- **No game flags in the client's `.env`**. A flag that changes what happens in the game (`DEV_SKIP_INTRO`, `DEV_SKIP_NAME`, `DEV_PHASE_BUTTONS`) belongs in the server's `.env`. The client keeps only build and presentation keys.
- **State changes when the server says so**, not when the user clicks and not when a local timer runs out. The client counts down to a server `expiresAt`, but waits for the event that follows.
- Hiding or disabling a button is information, based on server state. The server checks the action anyway.
- Dragging cards and the own rating vote show at once; when the server refuses they are put back (`resyncOnError`).

### Game phases

`lobby → starting → intro → board → czar → czar-result → (board | results) → lobby`

The server decides when a phase changes; `lobby.phase` in the store follows it. `gameRound` is the round shown to players, `currentRound` counts turns. Details: AGENTS.md *(server repo)*.

### Client architecture (inside `src/`)

- **`pages/Lobby.vue` is the socket hub.** It owns the connection and is the **only place that registers `socket.on(...)` listeners** (set up in `onMounted`, torn down in `onBeforeUnmount`). Each listener does one thing: translate a server event into a `LobbyStore` mutation. Child components never attach their own socket listeners.
- **`store/LobbyStore.ts` is the mirror.** It holds the client's copy of the game (players, phase, current round, timers, rating state, …) plus actions. Components read from it reactively and call its actions; they don't talk to the socket directly (with the small exception of fire-and-forget emits the store itself sends).
- **`store/ConnectionStore.ts`** wraps the socket singleton (`ws/socket.ts`): `ensureSocket()`, `getSocketSafe()`, `emitWithAck()`, and the own `playerId`. It opens the session after every (re)connect (`session:hello`: player id, server clock, pack list, game rules, dev flags) and bumps `reconnectTick`, on which `pages/Lobby.vue` fetches the state again.
- **Screens** live in `components/screens/game/` (`Lobby`, `Intro`, `Board`, `Results`, `FinalResults`), switched by phase in `screens/Game.vue`. `Board.vue` (drag/drop card play) and `Results.vue` (czar-result reveal + scoreboard + rating) are the two heavy, animation-dense components.

### Client ↔ server communication patterns

These four patterns recur everywhere — learn them before adding features:

1. **Request/response (acks):** for actions that need a direct answer (`room:create`, `room:join`, `room:state`, `round:next`, settings updates), the client uses `ConnectionStore.emitWithAck(event, payload)` and the handler replies via `cb({ ok } | { error })`. Wrap in-game actions in `LobbyStore.resyncOnError(...)`: when the server refuses, the client takes over the server state again.
2. **Broadcast → store → render (inbound):** the server `io.to(lobbyId).emit('domain:thing', payload)`; the listener in `pages/Lobby.vue` calls a `LobbyStore` action; components react to the store. To surface new server state on the client, you add all three links.
3. **Pending-tick (outbound from deep components):** UI components don't emit directly. Instead a store action sets a `pendingXxx` value and bumps a `pendingXxxTick` counter; a `watch(() => lobby.pendingXxxTick)` in `pages/Lobby.vue` performs the actual `socket.emit` and clears it (see `queueSelectedCard`, `queueSwapCard`). This keeps the socket centralized.
4. **Animation-tick:** to trigger an imperative (gsap) animation in response to a server event, the store bumps a tick (`selectedCardAnimTick`, `czarRatingVotedTick`, …) and the component `watch`es it. State that *describes* the world is reactive; one-shot *events* are modelled as ticks.

**Points during a round come from the server as `scores`.** The server does **not** broadcast `room:players-changed` during `czar-result`, because that would spoil the reveal. Instead `currentRound.scores` (and `czar:rating-result`) holds `{ playerId, from, to }` per player, and `Results.vue` only animates from `from` to `to`. A new way to score only needs the server.

**Timing is coupled between server timers and client animations** (e.g. `config/phaseDurations.ts` *(server repo)*, and `REVEAL_LEADIN_MS` in `services/czarRatingService.ts` *(server repo)* matching the reveal timeline in `Results.vue`). When you change an animation's length, check whether a server-side duration needs to move with it.

### Cards, packs, and settings

- **Card templating**: `:answer` = the played white card; `:name` = a name from a pool (player names, falling back to a default list when no player names are available). Resolution logic is **mirrored** in `src/utils/cards.ts` and `utils/cards.ts` *(server repo)* — keep them in sync.
- **Packs**: `pack.json` = metadata (`id`, `name`, `nsfw`, `language.supported_languages`, …); `cards/<lang>.json` = `{ black: [...], white: [...] }` indexed by `card_id`. Only the server has them. `session:hello` sends the pack list with links (`/packs/<id>/<hash>/<file>`, the hash is of the content, so browsers cache a file until it changes). `utils/cards.ts` downloads the cards of the lobby's packs in the active language; images load when shown and music when the pack info opens. Card data is reactive: a computed that resolves a card updates when the download is done.
- **Lobby settings**: defaults, limits and the options to choose from live only in `config/lobbySettings.ts` *(server repo)*. The client has just the type (`src/types/lobbySettings.ts`) and reads the options from `ConnectionStore.rules`. Settings are edited in the **Game tab of `screens/game/Lobby.vue`**, sent via `LobbyStore.updateLobbySettings`, and persisted on `Room.settings`. Adding a setting means touching all of these.
- **Lobby visibility** (`public` / `password` / `private`, default `private`) and `maxPlayers` (3–15) are lobby settings. The password itself is never a setting: it travels next to `settings` in `room:settings-update` / `room:create` and in `room:join`, and only a scrypt hash is kept on the `Room`. Public and password lobbies are listed by `room:list` (`pages/PublicLobbies.vue`).
- **Client path aliases** (`vite.config.ts`): `@`, `@components`, `@game`, `@store`, `@ws`, `@assets`. Vite `base` is `/card-madness/` (GitHub Pages).

## Adding a feature — the path through the layers

A new gameplay mechanic almost always touches this same chain, in order. Use it as a checklist (steps 1–4 are in the server repo):

1. **Config** — add point values to `config/points.ts` and/or settings (with limits, options + normalize) to `config/lobbySettings.ts` and `types/Room.ts`; add the type to `src/types/lobbySettings.ts` and `src/types/serverRules.ts`.
2. **Server rule** — implement the state change in `gameService.ts` (pure mutation returning `{ error } | { ... }`). Add new round/lobby state to the types in `types/`.
3. **Orchestration** — if it involves timing or phase flow, wire it in `phaseFlowService.ts` (or a dedicated service) using `phaseTimer`/`roundTimer`; change phases only via `phaseService.transitionPhase`.
4. **Socket entry** — add a handler in the matching `io/*.handlers.ts`, following the `domain:action` naming. Decide ack vs. broadcast.
5. **Client store** — add mirrored state + an action in `LobbyStore.ts`; use the pending-tick pattern for outbound intents and animation-ticks for one-shot effects; reset the state on round start / lobby reset.
6. **Client wiring** — register the inbound listener(s) in `pages/Lobby.vue` (and the matching `off` in `onBeforeUnmount`).
7. **UI** — render/animate in the relevant screen/component; settings UI goes in the Game tab of `screens/game/Lobby.vue`.
8. **Verify** — here: `npx tsc --noEmit -p .`, `npm test`, `npx vite build` (does not type-check `.vue` files) and `npm run check:contract`; in the server repo: `npm test`.

## Conventions

- **Language**: code, identifiers, and new comments in **English**. Existing comments/strings are a mix of English and Dutch — user-facing copy goes through `vue-i18n` (`src/locales/en.json`, `nl.json`), so add both `en` and `nl` keys for new UI text.
- **Indentation**: 4 spaces in TS/Vue (matches existing files).
- Match the surrounding style; prefer small domain-scoped changes over cross-cutting refactors.

## Gotchas

- **Don't commit pack content** — it is license-separated. Tests use the invented cards in `src/__tests__/packFixtures.ts`.
- **`.env` is git-ignored** but its values shape the build. Use `.env.example` as the contract; update it when you add a config key. The example file and the code must use identical key names — mismatches silently disable features.
- Lobby codes are 5-digit strings; treat lobby ids as strings throughout.
- The tests don't play the game in a browser — manually exercise create-lobby → join → ready → play a round when touching game flow.
