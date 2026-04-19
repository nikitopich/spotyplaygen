export class SpotifyAuthExpiredError extends Error {
  constructor(telegramUserId: number) {
    super(`Spotify token expired for user ${telegramUserId} and could not be refreshed`);
    this.name = 'SpotifyAuthExpiredError';
  }
}