# Task Breakdown — Spotify Playlist Generator Bot

**Iteration:** 01 · `spotify-playlist-generator`
**Total tasks:** 22
**Execution model:** Solo developer, sequential by wave

---

## Wave 1 — Foundation
*No dependencies. Must be done first.*

### T-01 · Config Module
**File:** `src/config/config.module.ts`
**Complexity:** S

Implement `@nestjs/config` with startup validation. App must fail fast if any required env var is missing.

Required vars: `TELEGRAM_BOT_TOKEN`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`, `ANTHROPIC_API_KEY`, `PORT`.

Optional tuning vars (read via `ConfigService`, with defaults):
- `PLAYLIST_DEFAULT_LIMIT` → `50`
- `BRIEF_MIN_TRACKS` → `15`
- `BRIEF_MAX_REPLACEMENT_ROUNDS` → `2`
- `PENDING_PLAYLIST_TTL_MS` → `300000`

AC:
- [x] App throws on startup if any required var is absent
- [x] Optional vars fall back to defaults when absent
- [x] `ConfigModule` is `isGlobal: true` in `AppModule`

---

### T-02 · Shared Interfaces
**File:** `src/shared/interfaces/` (update existing + add new)
**Complexity:** S

Complete all TypeScript interfaces from PRD §5. Add the missing ones to `spotify.interfaces.ts` and create `generation.interfaces.ts`.

```
// generation.interfaces.ts
VibeGenerationParams
BriefGenerationParams
ResolvedTrack
PendingPlaylist
```

AC:
- [x] All PRD §5 interfaces are defined with correct types
- [x] No `any` types
- 

---

## Wave 2 — Spotify Infrastructure
*Depends on: T-01, T-02*

### T-03 · Spotify HTTP Client
**File:** `src/modules/spotify/spotify-client.service.ts` *(new)*
**Complexity:** M

Axios-based HTTP client for Spotify Web API. Responsible for:
- Setting `Authorization: Bearer <accessToken>` on every request
- Auto-refreshing token when `expiresAt - 60s` is reached (call `POST accounts.spotify.com/api/token` with `refresh_token` grant)
- Updating `OAuthService` token store after refresh
- Throwing a typed `SpotifyAuthExpiredError` if refresh fails (caller prompts user to `/connect`)
- Handling `429` rate limit: wait `Retry-After` seconds, retry once

AC:
- [x] All requests include Authorization header
- [x] Token auto-refreshes before expiry
- [x] `429` retried once with correct delay
- [x] `SpotifyAuthExpiredError` thrown when refresh fails

---

### T-04 · OAuthService — Full Implementation
**File:** `src/modules/spotify/services/oauth.service.ts` *(implement stub)*
**Complexity:** M

Implement all methods:
- `buildAuthUrl(telegramUserId)` — PKCE Authorization URL with correct scopes and `state`
- `exchangeCode(code, telegramUserId)` — POST to Spotify token endpoint, store tokens
- `getTokens(telegramUserId)` / `isConnected(telegramUserId)` — token lookup
- `storeTokens(telegramUserId, tokens)` — upsert into Map
- `removeTokens(telegramUserId)` — for `/disconnect`
- `refreshTokens(telegramUserId)` — called by SpotifyClientService

Scopes: `playlist-modify-public playlist-modify-private user-read-private`

AC:
- [x] `buildAuthUrl` includes `state`, all required scopes, correct redirect URI
- [x] `exchangeCode` stores `expiresAt = Date.now() + expires_in * 1000`
- [x] `removeTokens` removes entry from Map

---

## Wave 3 — Spotify Feature Services
*Depends on: T-03, T-04*

### T-05 · UserService
**File:** `src/modules/spotify/services/user.service.ts` *(new)*
**Complexity:** S

`GET /me` → returns `{ spotifyUserId: string }`. Used by PlaylistService to create playlists under the user's account.

AC:
- [x] Returns Spotify user ID
- [x] Uses SpotifyClientService (not raw axios)

---

### T-06 · RecommendationsService — Full Implementation
**File:** `src/modules/spotify/services/recommendations.service.ts` *(implement stub)*
**Complexity:** S

`GET /recommendations` with typed params. Accepts `VibeGenerationParams` (minus mode/name), returns `ResolvedTrack[]`.

Param mapping: `seed_genres`, `seed_artists` (IDs), `target_energy`, `target_valence`, `target_danceability`, `target_tempo`, `target_acousticness`, `limit`.

AC:
- [x] Correctly maps VibeGenerationParams to query params
- [x] Returns empty array (not throw) when Spotify returns 0 tracks

---

### T-07 · SearchService
**File:** `src/modules/spotify/services/search.service.ts` *(new)*
**Complexity:** S

Two methods:
- `findArtistId(name: string): Promise<string | null>` — `GET /search?q=artist:"{name}"&type=artist&limit=1`
- `findTrackId(artist: string, track: string): Promise<string | null>` — `GET /search?q=track:"{track}" artist:"{artist}"&type=track&limit=1`

Returns `null` if no result (caller decides what to do).

AC:
- [x] Returns `null` (not throws) on 0 results
- [x] Returns `spotifyId` and `uri` from first result

---

### T-08 · PlaylistService — Full Implementation
**File:** `src/modules/spotify/services/playlist.service.ts` *(implement stub)*
**Complexity:** S

1. `POST /users/{userId}/playlists` → get playlist ID
2. `POST /playlists/{id}/tracks` with track URIs in batches of 100

Returns `{ playlistId, playlistUrl }`.

AC:
- [x] Correctly batches >100 tracks into multiple POST calls
- [x] Returns playlistUrl in format `https://open.spotify.com/playlist/{id}`

---

## Wave 4 — Claude Integration
*Depends on: T-02*

### T-09 · PromptParserService — Full Implementation
**File:** `src/modules/claude/services/prompt-parser.service.ts` *(implement stub)*
**Complexity:** L

Full implementation of unified mode-detecting Claude call.

**Method 1:** `parsePrompt(userPrompt, limit): Promise<VibeGenerationParams | BriefGenerationParams>`
- System prompt from PRD §4.1
- Parse and validate Claude's JSON response
- Type guard: `params.mode === 'vibe'` or `'brief'`

**Method 2:** `requestReplacements(unresolved: string[], originalPrompt: string): Promise<BriefTrack[]>`
- Replacement call from PRD §4.2
- Used in Mode 2 fallback loop

**Method 3 (Mode 2 with web search):** If `needs_web_search: true`:
- Re-call Claude with `web_search_20250305` tool enabled (Claude tool use API)
- Let Claude search, then extract the final track list from tool result

AC:
- [x] Returns correct type based on `mode` field
- [x] Throws `ClaudeParseError` if response is not valid JSON or doesn't match schema
- [x] `requestReplacements` returns correctly parsed track list
- [x] Web search re-call works when `needs_web_search: true`

---

## Wave 5 — Generation Pipelines
*Depends on: T-05, T-06, T-07, T-08, T-09*

### T-10 · Mode 1 Pipeline
**File:** `src/modules/generation/services/vibe-pipeline.service.ts` *(new module)*
**Complexity:** M

Orchestrates Mode 1 end-to-end:
1. Call `PromptParserService.parsePrompt()` → assert `mode === 'vibe'`
2. Resolve `seed_artist_names` → IDs via `SearchService.findArtistId()` (parallel)
3. Call `RecommendationsService.getRecommendations()` with resolved IDs
4. Return `ResolvedTrack[]`

AC:
- [x] Returns 50 tracks (or user-specified limit)
- [x] Continues if some artist names don't resolve (drops them from seeds)
- [x] Throws if Recommendations returns 0 tracks

---

### T-11 · Mode 2 Pipeline
**File:** `src/modules/generation/services/brief-pipeline.service.ts` *(new)*
**Complexity:** L

Orchestrates Mode 2 end-to-end:
1. Call `PromptParserService.parsePrompt()` → assert `mode === 'brief'`
2. If `needs_web_search: true`: re-call with web search (handled inside PromptParserService)
3. Parallel: resolve all `{ artist, track }` pairs via `SearchService.findTrackId()`
4. Collect unresolved → call `PromptParserService.requestReplacements()` → resolve again
5. Repeat max 2 rounds
6. If final count < 15 after 2 rounds: return `{ tracks, belowMinimum: true }`
7. Return `{ tracks: ResolvedTrack[], reasoning: string, belowMinimum: false }`

AC:
- [x] Resolution runs in parallel (`Promise.allSettled`)
- [x] Max 2 replacement rounds enforced
- [x] `belowMinimum: true` when < 15 tracks resolved

---

## Wave 6 — Bot Layer
*Depends on: T-04, T-10, T-11*

### T-12 · OAuth HTTP Callback Controller
**File:** `src/modules/spotify/oauth.controller.ts` *(new)*
**Complexity:** M

`GET /auth/callback?code=...&state=<telegramUserId>`

1. Extract `code` and `state` (= telegramUserId)
2. Call `OAuthService.exchangeCode(code, telegramUserId)`
3. Inject `@InjectBot()` bot instance → send Telegram message to user: *"✅ Spotify подключён! Теперь можешь генерировать плейлисты /generate"*
4. Return plain HTTP 200 response (or redirect to a success page)

AC:
- [x] Token stored after callback
- [x] User receives Telegram confirmation message
- [x] Invalid state (non-numeric) → 400 response

---

### T-13 · PendingPlaylistService
**File:** `src/modules/bot/services/pending-playlist.service.ts` *(new)*
**Complexity:** S

In-memory `Map<string, PendingPlaylist>` keyed by `telegramUserId`. Auto-expires entries after 5 minutes using `setTimeout`.

Methods: `set(userId, playlist)`, `get(userId): PendingPlaylist | undefined`, `delete(userId)`.

AC:
- [x] Entry automatically deleted after 5 min
- [x] `get` returns `undefined` for expired entries

---

### T-14 · Bot Commands: /start, /connect, /disconnect
**Files:**
- `src/modules/bot/commands/start.command.ts` *(update stub)*
- `src/modules/bot/commands/connect.command.ts` *(new)*
- `src/modules/bot/commands/disconnect.command.ts` *(new)*

**Complexity:** S

- `/start`: welcome text + commands list
- `/connect`: call `OAuthService.buildAuthUrl()`, send as inline button link
- `/disconnect`: call `OAuthService.removeTokens()`, confirm to user

AC:
- [x] `/connect` sends a clickable OAuth URL
- [x] `/disconnect` confirms token removal
- [x] All three commands register correctly in BotModule

---

### T-15 · /generate Command — Full Implementation
**File:** `src/modules/bot/commands/generate.command.ts` *(implement stub)*
**Complexity:** M

1. Guard: `OAuthService.isConnected()` → else reply *"Сначала подключи Spotify: /connect"*
2. Extract prompt from message text (everything after `/generate `)
3. Send typing action (`ctx.sendChatAction('typing')`)
4. Call `PromptParserService.parsePrompt()` → route to `VibePipelineService` or `BriefPipelineService`
5. On success: store in `PendingPlaylistService`, send preview message (FR-06 format)
6. Handle errors: Claude error, 0 tracks, `belowMinimum` case

**Preview message format:**
```
🎵 *{playlist_name}*

1. Artist — Track
2. Artist — Track
...
15. Artist — Track
_...and N more tracks_

_{reasoning}_ (Mode 2 only)
```
Inline keyboard: `[✓ Создать плейлист]` `[✗ Отмена]`

AC:
- [x] Guard works if user not connected
- [x] Typing indicator sent before processing
- [x] Preview shows first 15 + count of remaining
- [x] Mode 2 reasoning shown in italic
- [x] `belowMinimum` case shows warning + asks to proceed

---

### T-16 · Callback Query Handler
**File:** `src/modules/bot/handlers/callback.handler.ts` *(implement stub)*
**Complexity:** M

Handles inline keyboard button presses.

**[✓ Создать плейлист]:**
1. `PendingPlaylistService.get(userId)` → if expired: reply *"Запрос устарел. Сгенерируй заново."*
2. `UserService.getSpotifyUserId(userId)`
3. `PlaylistService.createPlaylist(userId, name, tracks)`
4. Edit original message: *"✅ Плейлист создан: {url} · {N} треков"*
5. `PendingPlaylistService.delete(userId)`

**[✗ Отмена]:**
1. Edit original message: *"Ок, плейлист не создан."*
2. `PendingPlaylistService.delete(userId)`

AC:
- [x] Expired pending playlist handled gracefully
- [x] Playlist URL returned in message
- [x] Message edited (not new message sent)
- [x] `SpotifyAuthExpiredError` → prompt to `/connect`

---

### T-17 · Free Text Handler
**File:** `src/modules/bot/handlers/message.handler.ts` *(implement stub)*
**Complexity:** S

On any text message that is not a command: reply *"Используй /generate <описание плейлиста>"*

AC:
- [x] Only fires on non-command text messages
- [x] Does not interfere with command handling

---

## Summary Table

| ID | Task | Wave | Complexity | Depends on |
|----|------|------|-----------|------------|
| T-01 | Config Module | 1 | S | — |
| T-02 | Shared Interfaces | 1 | S | — |
| T-03 | Spotify HTTP Client | 2 | M | T-01, T-02 |
| T-04 | OAuthService | 2 | M | T-01, T-02 |
| T-05 | UserService | 3 | S | T-03, T-04 |
| T-06 | RecommendationsService | 3 | S | T-03, T-04 |
| T-07 | SearchService | 3 | S | T-03, T-04 |
| T-08 | PlaylistService | 3 | S | T-03, T-04 |
| T-09 | PromptParserService | 4 | L | T-02 |
| T-10 | Mode 1 Pipeline | 5 | M | T-06, T-07, T-09 |
| T-11 | Mode 2 Pipeline | 5 | L | T-07, T-08, T-09 |
| T-12 | OAuth Callback Controller | 6 | M | T-04 |
| T-13 | PendingPlaylistService | 6 | S | T-02 |
| T-14 | /start /connect /disconnect | 6 | S | T-04 |
| T-15 | /generate Command | 6 | M | T-10, T-11, T-13 |
| T-16 | Callback Query Handler | 6 | M | T-05, T-08, T-13 |
| T-17 | Free Text Handler | 6 | S | — |