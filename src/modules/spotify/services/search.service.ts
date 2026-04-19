import { Injectable } from '@nestjs/common';
import { SpotifyClientService } from '../spotify-client.service';

interface SpotifySearchArtistResponse {
  artists: { items: { id: string; uri: string }[] };
}

interface SpotifySearchTrackResponse {
  tracks: { items: { id: string; uri: string }[] };
}

@Injectable()
export class SearchService {
  constructor(private readonly spotifyClient: SpotifyClientService) {}

  async findArtistId(telegramUserId: number, name: string): Promise<string | null> {
    const response = await this.spotifyClient.get<SpotifySearchArtistResponse>(
      telegramUserId,
      '/search',
      { q: `artist:"${name}"`, type: 'artist', limit: 1 },
    );
    return response.artists.items[0]?.id ?? null;
  }

  async findTrackId(telegramUserId: number, artist: string, track: string): Promise<string | null> {
    const response = await this.spotifyClient.get<SpotifySearchTrackResponse>(
      telegramUserId,
      '/search',
      { q: `track:"${track}" artist:"${artist}"`, type: 'track', limit: 1 },
    );
    return response.tracks.items[0]?.id ?? null;
  }
}