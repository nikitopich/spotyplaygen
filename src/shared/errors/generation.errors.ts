export class NoTracksFoundError extends Error {
  constructor() {
    super('Spotify returned no tracks for this request');
    this.name = 'NoTracksFoundError';
  }
}