const REQUIRED_ENV_VARS = [
  'TELEGRAM_BOT_TOKEN',
  'SPOTIFY_CLIENT_ID',
  'SPOTIFY_CLIENT_SECRET',
  'SPOTIFY_REDIRECT_URI',
  'ANTHROPIC_API_KEY',
] as const;

export const CONFIG_DEFAULTS = {
  PORT: 3000,
  PLAYLIST_DEFAULT_LIMIT: 50,
  BRIEF_MIN_TRACKS: 15,
  BRIEF_MAX_REPLACEMENT_ROUNDS: 2,
  PENDING_PLAYLIST_TTL_MS: 300_000,
} as const;

export function validateConfig(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const missing = REQUIRED_ENV_VARS.filter((key) => !config[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}`,
    );
  }
  return config;
}