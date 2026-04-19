# Idea Brief — Spotify Playlist Generator Bot

**Slug:** `spotify-playlist-generator`
**Status:** Draft
**Date:** 2026-02-28

---

## Problem

Spotify's native discovery (Discover Weekly, Radio) is passive — it learns from listening history but doesn't let users express *intent*. Creating a playlist from a specific vibe, activity, or sonic reference requires manual curation or multiple tool switches. DJs and mood-driven listeners need a way to describe what they want in plain language and get a ready-to-use playlist instantly.

## Idea

A Telegram bot that generates personalized Spotify playlists from natural language prompts, supporting two distinct modes:

### Mode 1 — Vibe/Genre/Purpose
User describes a mood, genre, activity, or atmosphere. Claude maps the description to Spotify audio features and seeds. Spotify Recommendations API returns matching tracks.

> *"Плейлист в стиле deep house для ночной готовки, немного меланхоличный"*
> *"Upbeat jazz for Sunday morning coffee"*

**Implementation:** Claude → `{ seed_genres, target_energy, target_valence, target_tempo, ... }` → `/recommendations`

### Mode 2 — Creative Brief / Curatorial Prompt
User describes a **multi-dimensional creative brief**: a combination of genre, sonic character, thematic/cultural positioning, reference tracks for aesthetic anchoring, and explicit exclusions. This goes far beyond "find similar tracks" — that's what Spotify Radio already does.

The real job: *I want music that occupies a specific aesthetic and cultural niche that I can describe but can't navigate to through Spotify's UI.*

> *"Хочу плейлист преимущественно из электронной музыки — сексуальной по характеру (со вздохами, ахами, похожими звуками и темпом), по типу Teenage Lust — The Jesus and Mary Chain или Aphex Twin — Windowlicker. Не эротическая попса (не Weeknd, не Too $hort), а именно музыка про секс как эстетику."*

This prompt encodes simultaneously:
- Genre constraint (`electronic`, not R&B/pop)
- Sonic/textual theme (sexual sounds as texture, not lyrics-driven pop sexuality)
- Reference tracks as aesthetic anchors (JAMC, Aphex Twin → subculture, edge, art-music sensibility)
- Negative constraint (Weeknd, Too $hort = mainstream/commercial sexuality)

**Why Spotify API alone fails here:** Spotify's similarity engine matches on audio features (tempo, energy, valence, spectral data). It does not understand subcultural positioning, thematic/lyrical content, or negative aesthetic constraints. Searching "sounds like Aphex Twin" in Spotify Radio gives IDM/ambient — not "music about sex as art".

**Implementation:**
1. Claude receives the full brief
2. Claude self-assesses whether its training knowledge is sufficient — if the niche is narrow, recent, or requires real-world community reception (reviews, scene context), Claude triggers **web search** before curating
3. Claude acts as a **music curator with subcultural knowledge** — reasons about artists/tracks satisfying all dimensions of the brief (genre + theme + cultural register + exclusions)
4. Claude outputs a list of specific `{ artist, track }` pairs + brief reasoning
5. Bot resolves each to a Spotify track ID via Search API
6. If a track doesn't resolve on Spotify: skip it, then ask Claude for a replacement within the same brief
7. Resolved IDs are added directly to the playlist (not fed into Recommendations — Claude *is* the recommendation engine here)

> **Key distinction:** In Mode 2, Claude replaces Spotify's recommendation engine entirely. Spotify is used only for track resolution and playlist creation. The intelligence lives in the LLM, not in audio feature matching.

## Target Audience

| Segment | Need |
|---------|------|
| **DJs** | Find new tracks that fit a set's energy/key; discover organically similar music |
| **Mood listeners** | Playlist for a specific activity, emotion, or moment without manual curation |
| **Music explorers** | Discover tracks similar to something they heard but can't describe in genre terms |

## Value Proposition

> *"Опиши что хочешь услышать — получи готовый плейлист в Spotify за 10 секунд."*

- No app switching — lives entirely in Telegram
- Natural language, not filters/sliders
- **Mode 1:** vibe/activity → audio feature targeting via Claude + Spotify Recommendations
- **Mode 2:** complex creative brief → Claude as curator (subcultural knowledge + optional web search) → Spotify as resolver only
- Handles what Spotify Radio can't: thematic content, cultural register, negative constraints
- Result lands directly in the user's Spotify account as a playable playlist

## Core User Flow

```
/connect  →  OAuth link  →  Spotify account linked
/generate  →  User types prompt  →  Bot detects mode (vibe vs. reference)
           →  Claude parses intent  →  Spotify API call  →  Playlist created
           →  Bot replies with playlist link + track count
```

## Constraints & Assumptions

- Stateless MVP: Spotify tokens stored in-memory (lost on restart)
- Spotify Free accounts can't play specific tracks on demand (playback limitation), but playlists are still creatable and visible
- Recommendations API seeds: max 5 total (genres + artists + tracks combined)
- Claude output must be deterministic JSON — use structured output or constrained prompt

## Open Questions

1. Should Mode 1 and Mode 2 be explicit commands or auto-detected from the prompt by Claude?
2. How many tracks per generated playlist? Fixed (20–30) or user-specified?
3. Should the bot show a preview (track list + Claude's reasoning) before creating, or create immediately?
4. Should Mode 1 and Mode 2 be explicit commands or auto-detected from the prompt by Claude?
5. How many tracks per generated playlist? Fixed (20–30) or user-specified?
6. Should the bot show a preview (track list + Claude's reasoning) before creating, or create immediately?

## Success Metrics (MVP)

- User can connect Spotify account and generate a playlist end-to-end
- Both prompt modes produce musically coherent results
- Generation time < 10 seconds from prompt to playlist link
