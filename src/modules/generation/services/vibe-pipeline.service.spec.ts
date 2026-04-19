import { Test, TestingModule } from '@nestjs/testing';
import { VibePipelineService } from './vibe-pipeline.service';
import { PromptParserService } from '../../claude/services/prompt-parser.service';
import { SearchService } from '../../spotify/services/search.service';
import { RecommendationsService } from '../../spotify/services/recommendations.service';
import { NoTracksFoundError } from '../../../shared/errors/generation.errors';
import { VibeGenerationParams } from '../../../shared/interfaces/generation.interfaces';

const mockPromptParser = { parsePrompt: jest.fn() };
const mockSearch = { findArtistId: jest.fn() };
const mockRecommendations = { getRecommendations: jest.fn() };

const VIBE_PARAMS: VibeGenerationParams = {
  mode: 'vibe',
  playlist_name: 'Morning Jazz',
  seed_genres: ['jazz'],
  limit: 50,
};

const TRACKS = Array.from({ length: 50 }, (_, i) => ({
  spotifyId: `id-${i}`,
  uri: `spotify:track:id-${i}`,
  name: `Track ${i}`,
  artist: 'Artist',
}));

describe('VibePipelineService', () => {
  let service: VibePipelineService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VibePipelineService,
        { provide: PromptParserService, useValue: mockPromptParser },
        { provide: SearchService, useValue: mockSearch },
        { provide: RecommendationsService, useValue: mockRecommendations },
      ],
    }).compile();
    service = module.get(VibePipelineService);
  });

  // TC-10-01: returns tracks from recommendations
  it('returns ResolvedTrack[] from recommendations', async () => {
    mockPromptParser.parsePrompt.mockResolvedValue(VIBE_PARAMS);
    mockRecommendations.getRecommendations.mockResolvedValue(TRACKS);

    const result = await service.run(1, 'upbeat jazz', 50);

    expect(result).toHaveLength(50);
    expect(mockRecommendations.getRecommendations).toHaveBeenCalledWith(
      1,
      VIBE_PARAMS,
      [],
    );
  });

  // TC-10-02: drops artist names that don't resolve (null)
  it('drops unresolved artist names and passes only resolved IDs', async () => {
    const params: VibeGenerationParams = {
      ...VIBE_PARAMS,
      seed_artist_names: ['Bonobo', 'UnknownArtist'],
    };
    mockPromptParser.parsePrompt.mockResolvedValue(params);
    mockSearch.findArtistId
      .mockResolvedValueOnce('bonobo-id')
      .mockResolvedValueOnce(null);
    mockRecommendations.getRecommendations.mockResolvedValue(TRACKS);

    await service.run(1, 'bonobo vibes', 50);

    expect(mockRecommendations.getRecommendations).toHaveBeenCalledWith(
      1,
      params,
      ['bonobo-id'],
    );
  });

  // TC-10-03: artist resolution runs in parallel
  it('resolves all artist names in parallel (Promise.allSettled)', async () => {
    const params: VibeGenerationParams = {
      ...VIBE_PARAMS,
      seed_artist_names: ['A', 'B', 'C'],
    };
    mockPromptParser.parsePrompt.mockResolvedValue(params);
    mockSearch.findArtistId.mockResolvedValue('some-id');
    mockRecommendations.getRecommendations.mockResolvedValue(TRACKS);

    await service.run(1, 'test', 50);

    expect(mockSearch.findArtistId).toHaveBeenCalledTimes(3);
  });

  // TC-10-04: throws NoTracksFoundError when recommendations returns empty
  it('throws NoTracksFoundError when Spotify returns 0 tracks', async () => {
    mockPromptParser.parsePrompt.mockResolvedValue(VIBE_PARAMS);
    mockRecommendations.getRecommendations.mockResolvedValue([]);

    await expect(service.run(1, 'test', 50)).rejects.toThrow(NoTracksFoundError);
  });
});
