# spotyplaygen

Telegram bot that generates Spotify playlists from natural language prompts.

Two generation modes, auto-detected by Claude:
- **Vibe** — mood/genre/activity → Spotify Recommendations API
- **Brief** — detailed creative brief with references and exclusions → Claude as curator

---

## Prerequisites

- Node.js 20+
- A Telegram bot token — create via [@BotFather](https://t.me/BotFather)
- A Spotify app — create at [developer.spotify.com](https://developer.spotify.com/dashboard)
- An Anthropic API key — get at [console.anthropic.com](https://console.anthropic.com)

---

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in `.env`:

| Variable | Where to get it |
|---|---|
| `TELEGRAM_BOT_TOKEN` | @BotFather → /newbot |
| `SPOTIFY_CLIENT_ID` | Spotify Dashboard → your app |
| `SPOTIFY_CLIENT_SECRET` | Spotify Dashboard → your app |
| `SPOTIFY_REDIRECT_URI` | Must match what's set in Spotify Dashboard (default: `http://localhost:3000/auth/callback`) |
| `ANTHROPIC_API_KEY` | console.anthropic.com |
| `PORT` | Port to listen on (default: `3000`) |

### 3. Configure Spotify redirect URI

In your Spotify app settings (Dashboard → Edit Settings → Redirect URIs), add:

```
http://localhost:3000/auth/callback
```

---

## Run

### Development

```bash
npm run start:dev
```

### Production

```bash
npm run build
npm run start:prod
```

---

## Usage

1. Open your bot in Telegram
2. Send `/start` to see available commands
3. Send `/connect` and click the link to authorize Spotify
4. Send `/generate <your prompt>` to create a playlist

### Example prompts

```
/generate upbeat jazz for morning coffee
/generate deep house, 30 tracks
/generate post-punk with dark energy, no guitars, references: Joy Division, early Cure
/generate music for a late-night drive through neon-lit streets
```

5. Preview the first 15 tracks, then tap **✓ Создать плейлист** to save to Spotify
6. Use `/disconnect` to remove your Spotify token

---

## Running tests

```bash
npm test
```
