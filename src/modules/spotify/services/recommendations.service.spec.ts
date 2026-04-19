import { Test, TestingModule } from '@nestjs/testing';
import { RecommendationsService } from './recommendations.service';
import { SpotifyClientService } from '../spotify-client.service';
import { VibeGenerationParams } from '../../../shared/interfaces/generation.interfaces';

const mockSpotifyClient = { get: jest.fn() };

const BASE_PARAMS: VibeGenerationParams = {
  mode: 'vibe',
  playlist_name: 'Test Playlist',
  seed_genres: ['jazz'],
  limit: 50,
};

describe('RecommendationsService', () => {
  let service: RecommendationsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RecommendationsService,
        { provide: SpotifyClientService, useValue: mockSpotifyClient },
      ],
    }).compile();
    service = module.get(RecommendationsService);
  });

  // TC-04-01: correct audio features passed to Spotify
  it('calls /recommendations with seed_genres and audio feature targets', async () => {
    mockSpotifyClient.get.mockResolvedValue({
      tracks: [
        { id: '1', uri: 'spotify:track:1', name: 'Song A', artists: [{ name: 'Artist A' }] },
      ],
    });

    await service.getRecommendations(123, {
      ...BASE_PARAMS,
      target_energy: 0.8,
      target_valence: 0.6,
    }, []);

    expect(mockSpotifyClient.get).toHaveBeenCalledWith(
      123,
      '/recommendations',
      expect.objectContaining({
        seed_genres: 'jazz',
        target_energy: 0.8,
        target_valence: 0.6,
        limit: 50,
      }),
    );
  });

  // TC-04-02: user-specified limit is respected
  it('passes custom limit when specified', async () => {
    mockSpotifyClient.get.mockResolvedValue({ tracks: [] });

    await service.getRecommendations(123, { ...BASE_PARAMS, limit: 30 }, []);

    expect(mockSpotifyClient.get).toHaveBeenCalledWith(
      123,
      '/recommendations',
      expect.objectContaining({ limit: 30 }),
    );
  });

  // TC-04-03: resolved artist IDs passed as seed_artists
  it('includes resolved artist IDs in seed_artists param', async () => {
    mockSpotifyClient.get.mockResolvedValue({ tracks: [] });

    await service.getRecommendations(123, BASE_PARAMS, ['artist-id-42']);

    expect(mockSpotifyClient.get).toHaveBeenCalledWith(
      123,
      '/recommendations',
      expect.objectContaining({ seed_artists: 'artist-id-42' }),
    );
  });

  // TC-04-04: returns empty array without throwing when Spotify returns 0 tracks
  it('returns empty array when Spotify returns no tracks', async () => {
    mockSpotifyClient.get.mockResolvedValue({ tracks: [] });

    const result = await service.getRecommendations(123, BASE_PARAMS, []);

    expect(result).toEqual([]);
  });

  it('maps Spotify track response to ResolvedTrack shape', async () => {
    mockSpotifyClient.get.mockResolvedValue({
      tracks: [
        { id: 'abc', uri: 'spotify:track:abc', name: 'Song A', artists: [{ name: 'Artist A' }] },
      ],
    });

    const result = await service.getRecommendations(123, BASE_PARAMS, []);

    expect(result).toEqual([
      { spotifyId: 'abc', uri: 'spotify:track:abc', name: 'Song A', artist: 'Artist A' },
    ]);
  });
});