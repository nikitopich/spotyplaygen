import { Injectable } from '@nestjs/common';
import { SpotifyClientService } from '../spotify-client.service';
import { ResolvedTrack } from '../../../shared/interfaces/generation.interfaces';
import { SpotifyPlaylist } from '../../../shared/interfaces/spotify.interfaces';

const BATCH_SIZE = 100;

interface SpotifyCreatePlaylistResponse {
  id: string;
  external_urls: { spotify: string };
}

@Injectable()
export class PlaylistService {
  constructor(private readonly spotifyClient: SpotifyClientService) {}

  async createPlaylist(
    telegramUserId: number,
    spotifyUserId: string,
    name: string,
    tracks: ResolvedTrack[],
  ): Promise<SpotifyPlaylist> {
    const created = await this.spotifyClient.post<SpotifyCreatePlaylistResponse>(
      telegramUserId,
      `/users/${spotifyUserId}/playlists`,
      { name, public: false },
    );

    const uris = tracks.map((t) => t.uri);
    for (let i = 0; i < uris.length; i += BATCH_SIZE) {
      await this.spotifyClient.post(
        telegramUserId,
        `/playlists/${created.id}/tracks`,
        { uris: uris.slice(i, i + BATCH_SIZE) },
      );
    }

    return { id: created.id, url: created.external_urls.spotify };
  }
}