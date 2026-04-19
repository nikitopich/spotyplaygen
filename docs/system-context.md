# System Context — spotyplaygen

## Project Overview
A Telegram bot that generates personalized Spotify playlists from natural language prompts. Two generation modes, auto-detected by Claude from the user's intent.

**Core Flow:**
1. User connects Spotify account via OAuth (`/connect`)
2. User sends a playlist prompt via `/generate <prompt>`
3. Claude detects mode and generates playlist plan:
   - **Mode 1 (Vibe):** audio feature targets → Spotify Recommendations API → 50 tracks
   - **Mode 2 (Curatorial Brief):** specific `{ artist, track }` pairs (+ optional web search) → resolved via Spotify Search → added directly to playlist
4. Bot shows preview (track list + reasoning) with confirmation buttons
5. On confirm: playlist created in user's Spotify account, link returned

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 20+, TypeScript (strict) |
| Framework | NestJS |
| Telegram | nestjs-telegraf (Telegraf v4) |
| AI/LLM | Anthropic Claude API (`claude-sonnet-4-6`) |
| Music API | Spotify Web API (axios, no wrapper) |
| Auth | Spotify OAuth 2.0 PKCE |
| State | In-memory (stateless, no DB) |
| Testing | Jest |

## Key Architectural Decisions

### Stateless Design
No database or cache layer. Spotify tokens stored in-memory `Map<telegramUserId, SpotifyTokens>`. Lost on restart — users re-authenticate. Acceptable for MVP.

### LLM as Dual-Mode Generator
Two generation modes, auto-detected by Claude from the prompt:
- **Mode 1 (Vibe):** Claude outputs audio feature targets → Spotify Recommendations API
- **Mode 2 (Curatorial Brief):** Claude acts as curator (subcultural knowledge + optional web search) → outputs specific `{ artist, track }` pairs → resolved via Spotify Search → added directly to playlist

Mode 2 handles what Spotify Radio cannot: thematic content, cultural register, negative constraints.

### NestJS for HTTP + Bot
NestJS serves dual purpose: Telegraf webhook endpoint + Spotify OAuth callback HTTP controller (`GET /auth/callback`). Single process.

### Preview Before Create
After generation, bot sends a preview (first 15 tracks + Mode 2 reasoning) with inline keyboard `[✓ Создать] [✗ Отмена]`. Pending state expires in 5 min.

## Environment Variables

```
# Required
TELEGRAM_BOT_TOKEN=        # BotFather token
SPOTIFY_CLIENT_ID=         # Spotify app client ID
SPOTIFY_CLIENT_SECRET=     # Spotify app client secret
SPOTIFY_REDIRECT_URI=      # OAuth callback URL
ANTHROPIC_API_KEY=         # Anthropic API key
PORT=3000

# Tunable (optional, defaults shown)
PLAYLIST_DEFAULT_LIMIT=50          # tracks per playlist
BRIEF_MIN_TRACKS=15                # Mode 2 minimum before warning
BRIEF_MAX_REPLACEMENT_ROUNDS=2     # Mode 2 max Claude replacement calls
PENDING_PLAYLIST_TTL_MS=300000     # preview expiry (5 min)
```

## Current Implementation Status

### Scaffolded (stubs, not yet functional)
- [x] Project structure (NestJS + nestjs-telegraf modules)
- [x] `src/main.ts` + `src/app.module.ts`
- [x] `src/modules/bot/` — BotModule, /start stub, /generate stub, message handler stub
- [x] `src/modules/spotify/` — SpotifyModule, OAuthService (buildAuthUrl only), Recommendations stub, Playlist stub
- [x] `src/modules/claude/` — ClaudeModule, PromptParserService (Mode 1 only, outdated schema)
- [x] `src/shared/interfaces/spotify.interfaces.ts` (partial, needs update to PRD schemas)

### Pending Implementation (see tasks.md)
- [ ] T-01: Config module with env validation + tunable params
- [ ] T-02: Complete shared interfaces (VibeGenerationParams, BriefGenerationParams, ResolvedTrack, PendingPlaylist)
- [ ] T-03: Spotify HTTP client (auth header, auto-refresh, 429 retry)
- [ ] T-04: OAuthService — exchangeCode, removeTokens, refresh
- [ ] T-05–T-08: UserService, RecommendationsService, SearchService, PlaylistService
- [ ] T-09: PromptParserService — Mode 1 + Mode 2 + web search tool use
- [ ] T-10–T-11: Generation pipelines (Vibe + Brief)
- [ ] T-12–T-17: Bot commands, OAuth callback controller, callback query handler
- [ ] T-18–T-21: Unit tests

## Discovery Docs
- Idea Brief: `docs/discovery/01-spotify-playlist-generator/idea-brief.md`
- PRD: `docs/discovery/01-spotify-playlist-generator/prd.md`
- Tasks: `docs/discovery/01-spotify-playlist-generator/tasks.md`

## External API Notes

### Spotify Endpoints Used
| Endpoint | Purpose |
|----------|---------|
| `GET /recommendations` | Mode 1 track generation |
| `GET /search?type=track` | Mode 2 track resolution |
| `GET /search?type=artist` | Mode 1 artist seed resolution |
| `GET /me` | Get Spotify user ID |
| `POST /users/{id}/playlists` | Create playlist |
| `POST /playlists/{id}/tracks` | Add tracks (batches of 100) |
| `POST accounts.spotify.com/api/token` | OAuth exchange + token refresh |

Required scopes: `playlist-modify-public playlist-modify-private user-read-private`

### Claude Output Contracts
See `docs/discovery/01-spotify-playlist-generator/prd.md` § 4 for full schemas.

**Mode 1 (Vibe):** `{ mode: "vibe", playlist_name, seed_genres, seed_artist_names?, target_energy?, target_valence?, target_danceability?, target_tempo?, target_acousticness?, limit }`

**Mode 2 (Brief):** `{ mode: "brief", playlist_name, needs_web_search, reasoning, tracks: [{ artist, track, reason }] }`