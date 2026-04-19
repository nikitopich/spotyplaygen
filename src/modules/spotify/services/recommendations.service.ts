import { Injectable } from '@nestjs/common';
import { SpotifyClientService } from '../spotify-client.service';
import { VibeGenerationParams } from '../../../shared/interfaces/generation.interfaces';
import { ResolvedTrack } from '../../../shared/interfaces/generation.interfaces';

interface SpotifyRecommendationsResponse {
  tracks: Array<{
    id: string;
    uri: string;
    name: string;
    artists: { name: string }[];
  }>;
}

@Injectable()
export class RecommendationsService {
  constructor(private readonly spotifyClient: SpotifyClientService) {}

  async getRecommendations(
    telegramUserId: number,
    params: VibeGenerationParams,
    seedArtistIds: string[],
  ): Promise<ResolvedTrack[]> {
    const query: Record<string, string | number> = {
      seed_genres: params.seed_genres.join(','),
      limit: params.limit,
    };

    if (seedArtistIds.length > 0) {
      query.seed_artists = seedArtistIds.join(',');
    }

    if (params.target_energy !== undefined) query.target_energy = params.target_energy;
    if (params.target_valence !== undefined) query.target_valence = params.target_valence;
    if (params.target_danceability !== undefined) query.target_danceability = params.target_danceability;
    if (params.target_tempo !== undefined) query.target_tempo = params.target_tempo;
    if (params.target_acousticness !== undefined) query.target_acousticness = params.target_acousticness;

    const response = await this.spotifyClient.get<SpotifyRecommendationsResponse>(
      telegramUserId,
      '/recommendations',
      query,
    );

    return response.tracks.map((track) => ({
      spotifyId: track.id,
      uri: track.uri,
      name: track.name,
      artist: track.artists[0]?.name ?? '',
    }));
  }
}