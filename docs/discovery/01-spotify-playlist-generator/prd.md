# PRD — Spotify Playlist Generator Bot

**Iteration:** 01 · `spotify-playlist-generator`
**Status:** Ready for implementation
**Date:** 2026-02-28
**Stack:** NestJS · nestjs-telegraf · Claude API · Spotify Web API

---

## 1. Overview

A Telegram bot that generates personalized Spotify playlists from natural language prompts. Two generation modes, auto-detected by Claude:

- **Mode 1 (Vibe)** — mood/genre/activity → Spotify Recommendations API (audio feature targeting)
- **Mode 2 (Curatorial Brief)** — multi-dimensional creative brief → Claude as curator → Spotify as track resolver

The key differentiator from Spotify Radio: Mode 2 understands thematic content, subcultural positioning, and negative aesthetic constraints — things Spotify's audio-feature engine cannot express.

---

## 2. User Stories

| ID | As a... | I want to... | So that... |
|----|---------|--------------|------------|
| US-01 | user | connect my Spotify account via the bot | my playlists are created in my account |
| US-02 | user | type a vibe/mood/activity in natural language | I get a matching playlist without using Spotify's UI |
| US-03 | user | describe a complex aesthetic brief with references and exclusions | I get a curated playlist Spotify Radio can't produce |
| US-04 | user | see a preview of tracks before the playlist is created | I can confirm the bot understood my intent |
| US-05 | user | specify how many tracks I want | the playlist fits my listening session |
| US-06 | user | disconnect my Spotify account | my token is removed from the bot |

---

## 3. Functional Requirements

### FR-01 — Spotify OAuth Connect

- `/connect` command sends an OAuth authorization URL with `state=<telegramUserId>`
- Scopes: `playlist-modify-public playlist-modify-private user-read-private`
- After user authorizes, Spotify redirects to `GET /auth/callback?code=...&state=<telegramUserId>`
- Bot exchanges code for `access_token` + `refresh_token`, stores in in-memory `Map<telegramUserId, SpotifyTokens>`
- HTTP callback controller sends a Telegram message to the user: *"Spotify подключён! Теперь можешь генерировать плейлисты."*
- `/disconnect` command removes the user's token from the map

### FR-02 — Playlist Generation Entry Point

- `/generate <prompt>` — triggers generation
- If user sends free text (non-command), bot replies: *"Используй /generate <описание>"*
- If user is not connected: bot replies with *"Сначала подключи Spotify: /connect"*
- Bot sends a typing indicator while generating

### FR-03 — Mode Auto-Detection

Claude receives the prompt and determines the generation mode. The decision is part of the first Claude API call (no separate classification step).

**Routing logic (Claude's responsibility):**
- Mode 1: prompt describes atmosphere, activity, genre, mood — no specific tracks as aesthetic references, no thematic/cultural constraints
- Mode 2: prompt contains reference tracks/artists as aesthetic anchors, thematic/cultural content requirements, or explicit exclusions

### FR-04 — Mode 1: Vibe Generation

**Pipeline:**
1. Claude call → structured JSON with audio feature targets + seed genres
2. Resolve seed artist names (if any) to Spotify artist IDs via Search API
3. `GET /recommendations` with resolved seeds and feature targets, `limit=50`
4. Show preview (see FR-06)

**Default track count:** 50 (user can override: *"...30 треков"*)

**Claude output contract (Mode 1):**
```json
{
  "mode": "vibe",
  "playlist_name": "string",
  "seed_genres": ["string"],
  "seed_artist_names": ["string"],
  "target_energy": "0.0–1.0",
  "target_valence": "0.0–1.0",
  "target_danceability": "0.0–1.0",
  "target_tempo": "60–200",
  "target_acousticness": "0.0–1.0",
  "limit": 50
}
```
Rules: `seed_genres + seed_artist_names` ≤ 5 total seeds. All `target_*` fields are optional.

**Test Cases:**
- TC-04-01: User sends `/generate upbeat jazz for morning coffee` → Spotify `/recommendations` called with `seed_genres=jazz`, `target_energy` and `target_valence` set → 50 tracks returned → preview displayed
- TC-04-02: User sends `/generate deep house 30 tracks` → Spotify called with `limit=30`
- TC-04-03: Claude returns `seed_artist_names: ["Bonobo"]` → `/search?q=Bonobo&type=artist` called first, resolved `artist_id` passed as `seed_artists` to `/recommendations`
- TC-04-04: Spotify `/recommendations` returns empty array → user receives *"Spotify couldn't find tracks for this request. Try rephrasing."*

### FR-05 — Mode 2: Curatorial Brief Generation

**Pipeline:**
1. Claude call (with optional web search tool) → structured list of `{ artist, track }` pairs
2. If `needs_web_search: true` in Claude's response, re-invoke with web search tool enabled
3. Resolve each `{ artist, track }` to a Spotify track ID via `GET /search?q=artist+track&type=track&limit=1`
4. Unresolved tracks (0 results on Spotify): collect and send back to Claude in a follow-up call asking for replacements within the same brief
5. Repeat max `BRIEF_MAX_REPLACEMENT_ROUNDS` rounds (default: `2`)
6. If resolved count < `BRIEF_MIN_TRACKS` (default: `15`): warn user, offer to proceed with what was found
7. Show preview (see FR-06)

**Default track count:** 50 (Claude targets ~50; accepts fewer if niche is genuinely narrow)

**Claude output contract (Mode 2):**
```json
{
  "mode": "brief",
  "playlist_name": "string",
  "needs_web_search": true | false,
  "reasoning": "string",
  "tracks": [
    { "artist": "string", "track": "string", "reason": "string" }
  ]
}
```

**Test Cases:**
- TC-05-01: User submits a detailed creative brief → Claude returns 20 tracks, all resolve via `/search` → preview shown with reasoning text
- TC-05-02: Claude returns 20 tracks, 3 not found on Spotify → replacement round triggered, Claude returns 3 substitutes, all resolve → preview shows 20 tracks
- TC-05-03: After 2 replacement rounds only 10 tracks resolved (< `BRIEF_MIN_TRACKS=15`) → bot sends *"Only 10 tracks found — niche request. Create playlist anyway?"* with inline buttons
- TC-05-04: Claude returns `needs_web_search: true` → second Claude call made with web search tool enabled → final track list returned and resolved
- TC-05-05: All tracks unresolved after 2 replacement rounds → `belowMinimum: true` returned, user warned before any playlist creation

### FR-06 — Preview & Confirmation

After generation (both modes), bot sends:
- Playlist name (suggested by Claude)
- Numbered track list: first 15 tracks shown, *"...and N more"* for the rest
- Mode 2 only: Claude's `reasoning` field shown as italic text below the list
- Inline keyboard: **[✓ Создать плейлист]** · **[✗ Отмена]**

On **Создать плейлист**:
1. `POST /users/{spotify_user_id}/playlists` with the playlist name
2. `POST /playlists/{playlist_id}/tracks` with all track URIs (in batches of 100)
3. Bot replies with playlist URL + track count

On **Отмена**: bot replies *"Ок, плейлист не создан."*

**Test Cases:**
- TC-06-01: Generation completes with 30 tracks → preview shows first 15 numbered tracks + *"...and 15 more"* + two inline buttons
- TC-06-02: Mode 2 generation completes → preview includes Claude's `reasoning` text in addition to the track list
- TC-06-03: User taps [✓ Create playlist] → `SpotifyClientService` (mocked) called to create playlist and add tracks → bot replies with URL and track count
- TC-06-04: User taps [✗ Cancel] → bot replies with cancellation message, no `SpotifyClientService` calls made
- TC-06-05: `PendingPlaylistService` initialized with `ttlMs=50` → after 50ms `get(userId)` returns `undefined` → no waiting for real 5-min TTL
- TC-06-06: Playlist has 150 tracks, `SpotifyClientService.post` mocked → assert called twice for track insertion (batches of 100 + 50)

### FR-07 — Token Refresh

Before every Spotify API call, check `tokens.expiresAt`. If expired (or within 60s of expiry), call `POST https://accounts.spotify.com/api/token` with `grant_type=refresh_token`. Update stored tokens. If refresh fails, prompt user to `/connect` again.

**Test Cases:**
- TC-07-01: Token `expiresAt` set to `Date.now() - 1` (already expired) → `SpotifyClientService` calls refresh endpoint before making the actual request
- TC-07-02: Token `expiresAt` set to `Date.now() + 30_000` (within 60s buffer) → refresh triggered proactively
- TC-07-03: Refresh endpoint (mocked) returns 400 → `SpotifyAuthExpiredError` thrown, token removed from store
- TC-07-04: Spotify returns 429 with `Retry-After: 1` (mocked) → same request retried once after delay, succeeds on second attempt

---

## 4. API Contracts

### 4.1 Claude — Unified Generation Prompt (System)

```
You are an expert music curator with deep knowledge of genres, subcultures, and music aesthetics.

Given a user's playlist request, do two things:
1. Determine the generation mode:
   - "vibe": mood/activity/atmosphere prompt, no specific aesthetic references or thematic constraints
   - "brief": contains reference tracks/artists as anchors, thematic content, cultural positioning, or explicit exclusions

2. Generate the playlist:
   - For "vibe": output Spotify audio feature targets and seed genres
   - For "brief": output a curated list of specific { artist, track } pairs that satisfy ALL dimensions
     of the brief (genre, theme, cultural register, exclusions). Target ~{limit} tracks.
     Self-assess: if the niche is narrow, recent, or you lack confidence in real-world reception,
     set needs_web_search: true (web search will be run before you proceed).

Respond ONLY with valid JSON matching the schema for the detected mode.
```

### 4.2 Claude — Replacement Call (Mode 2 Fallback)

```
The following tracks from your previous curation could not be found on Spotify:
{unresolved_list}

Suggest replacements that fit the same brief:
"{original_prompt}"

Respond with JSON: { "tracks": [{ "artist", "track", "reason" }] }
```

### 4.3 Spotify Endpoints Used

| Method | Endpoint | Purpose |
|--------|----------|---------|
| `GET` | `/recommendations` | Mode 1 track generation |
| `GET` | `/search?q=...&type=track&limit=1` | Mode 2 track resolution |
| `GET` | `/me` | Get user ID for playlist creation |
| `POST` | `/users/{id}/playlists` | Create playlist |
| `POST` | `/playlists/{id}/tracks` | Add tracks (batches of 100) |
| `POST` | `accounts.spotify.com/api/token` | OAuth exchange + refresh |

---

## 5. Data Models

```typescript
// Stored in-memory per Telegram user
interface SpotifyTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // Unix ms timestamp
}

// Claude Mode 1 output
interface VibeGenerationParams {
  mode: 'vibe';
  playlist_name: string;
  seed_genres: string[];
  seed_artist_names?: string[];
  target_energy?: number;
  target_valence?: number;
  target_danceability?: number;
  target_tempo?: number;
  target_acousticness?: number;
  limit: number;
}

// Claude Mode 2 output
interface BriefGenerationParams {
  mode: 'brief';
  playlist_name: string;
  needs_web_search: boolean;
  reasoning: string;
  tracks: Array<{ artist: string; track: string; reason: string }>;
}

// Resolved Spotify track
interface ResolvedTrack {
  spotifyId: string;
  uri: string;       // spotify:track:{id}
  name: string;
  artist: string;
}

// Preview state (held between preview message and confirmation)
interface PendingPlaylist {
  name: string;
  tracks: ResolvedTrack[];
  reasoning?: string; // Mode 2 only
  expiresAt: number;  // auto-expire after 5 min
}
```

---

## 6. Error Handling

| Scenario | Bot Response |
|----------|-------------|
| User not connected | *"Сначала подключи Spotify: /connect"* |
| Token expired, refresh failed | *"Сессия истекла. Переподключись: /connect"* |
| Claude API error | *"Не удалось обработать запрос. Попробуй ещё раз."* |
| Spotify Recommendations returns 0 tracks | *"Spotify не нашёл треков по этому запросу. Попробуй уточнить."* |
| Mode 2: resolved count < `BRIEF_MIN_TRACKS` after `BRIEF_MAX_REPLACEMENT_ROUNDS` | *"Нашлось только N треков — нишевый запрос. Создать плейлист из N треков?"* + inline buttons |
| Spotify rate limit (429) | Wait `Retry-After` seconds, retry once silently |
| Invalid seed genre (Spotify rejects) | Log, drop the genre, proceed with remaining seeds |
| Preview expired (user confirms after 5 min) | *"Запрос устарел. Сгенерируй плейлист заново."* |

---

## 7. Non-Functional Requirements

- Generation (prompt → preview) < 15 seconds (P90)
- Mode 2 track resolution runs in parallel (Promise.allSettled)
- PendingPlaylist state auto-expires after 5 minutes
- No PII logged (no usernames, no prompt content in logs — only telegramUserId for session tracking)

### Tunable Parameters (env vars with defaults)

| Env Var | Default | Description |
|---------|---------|-------------|
| `PLAYLIST_DEFAULT_LIMIT` | `50` | Default track count per generated playlist |
| `BRIEF_MIN_TRACKS` | `15` | Minimum resolved tracks before warning user (Mode 2) |
| `BRIEF_MAX_REPLACEMENT_ROUNDS` | `2` | Max Claude replacement call rounds (Mode 2) |
| `PENDING_PLAYLIST_TTL_MS` | `300000` | Preview expiry in ms (5 min) |

---

## 8. Bot Commands Summary

| Command | Description |
|---------|-------------|
| `/start` | Welcome message + usage instructions |
| `/connect` | Send Spotify OAuth link |
| `/disconnect` | Remove Spotify token from memory |
| `/generate <prompt>` | Generate playlist from prompt |

---

## 9. Test Strategy

### Unit Tests
- `PromptParserService.parsePrompt()` — mock Claude, assert correct mode detection and output schema
- `OAuthService.buildAuthUrl()` — assert correct params and scopes
- `OAuthService.isExpired()` / token refresh logic
- `RecommendationsService.getRecommendations()` — mock Spotify, assert query params
- `PlaylistService.createPlaylist()` — mock Spotify, assert batch splitting for >100 tracks
- Mode 2 replacement round logic — assert max 2 rounds, correct fallback behavior

### Integration Tests (manual / e2e)
- Full Mode 1 flow: `/connect` → `/generate upbeat jazz` → preview → create → playlist link
- Full Mode 2 flow: complex brief → preview with reasoning → create
- Unresolved track fallback: force a track that doesn't exist on Spotify
- Token refresh: test with expired token

### Acceptance Criteria
- [ ] `/connect` produces a valid OAuth URL and stores tokens after callback
- [ ] `/generate` with a vibe prompt produces a 50-track playlist via Spotify Recommendations
- [ ] `/generate` with a curatorial brief produces a playlist via Claude curation
- [ ] Preview is shown before playlist creation in both modes
- [ ] Mode 2 reasoning is displayed in preview
- [ ] Unresolved tracks trigger a replacement call (max 2 rounds)
- [ ] `/disconnect` clears the user's token