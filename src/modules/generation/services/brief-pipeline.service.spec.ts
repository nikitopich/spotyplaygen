import { Test, TestingModule } from '@nestjs/testing';
import { BriefPipelineService } from './brief-pipeline.service';
import { PromptParserService } from '../../claude/services/prompt-parser.service';
import { SearchService } from '../../spotify/services/search.service';
import { BriefGenerationParams, BriefTrack } from '../../../shared/interfaces/generation.interfaces';

const mockPromptParser = { parsePrompt: jest.fn(), requestReplacements: jest.fn() };
const mockSearch = { findTrackId: jest.fn() };

const BRIEF_PARAMS: BriefGenerationParams = {
  mode: 'brief',
  playlist_name: 'Post-Punk Collection',
  needs_web_search: false,
  reasoning: 'Selected for dark energy',
  tracks: [
    { artist: 'Joy Division', track: 'Atmosphere', reason: 'Essential' },
    { artist: 'The Cure', track: 'Lovesong', reason: 'Classic' },
  ],
};

function makeTrack(artist: string, track: string) {
  return { artist, track, reason: 'test' };
}

describe('BriefPipelineService', () => {
  let service: BriefPipelineService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BriefPipelineService,
        { provide: PromptParserService, useValue: mockPromptParser },
        { provide: SearchService, useValue: mockSearch },
      ],
    }).compile();
    service = module.get(BriefPipelineService);
  });

  // TC-11-01: all tracks resolve → return them with reasoning
  it('returns resolved tracks and reasoning when all tracks found on Spotify', async () => {
    mockPromptParser.parsePrompt.mockResolvedValue(BRIEF_PARAMS);
    mockSearch.findTrackId
      .mockResolvedValueOnce('id-1')
      .mockResolvedValueOnce('id-2');

    const result = await service.run(1, 'dark post-punk', 50);

    expect(result.tracks).toHaveLength(2);
    expect(result.reasoning).toBe('Selected for dark energy');
    expect(result.playlistName).toBe('Post-Punk Collection');
  });

  // TC-11-02: resolution runs in parallel
  it('resolves all tracks in parallel', async () => {
    mockPromptParser.parsePrompt.mockResolvedValue(BRIEF_PARAMS);
    mockSearch.findTrackId.mockResolvedValue('some-id');

    await service.run(1, 'test', 50);

    // Both tracks resolved in one batch (2 calls total, no sequential waits)
    expect(mockSearch.findTrackId).toHaveBeenCalledTimes(2);
  });

  // TC-11-03: unresolved tracks trigger replacement round
  it('calls requestReplacements when some tracks are unresolved', async () => {
    const params: BriefGenerationParams = {
      ...BRIEF_PARAMS,
      tracks: [
        makeTrack('Joy Division', 'Atmosphere'),
        makeTrack('Unknown', 'Missing Track'),
      ],
    };
    mockPromptParser.parsePrompt.mockResolvedValue(params);
    mockSearch.findTrackId
      .mockResolvedValueOnce('id-1')   // Joy Division resolves
      .mockResolvedValueOnce(null)     // Unknown does not
      .mockResolvedValueOnce('id-2');  // replacement resolves

    const replacement: BriefTrack = { artist: 'The Cure', track: 'Lovesong', reason: 'Sub' };
    mockPromptParser.requestReplacements.mockResolvedValue([replacement]);

    const result = await service.run(1, 'test', 50);

    expect(mockPromptParser.requestReplacements).toHaveBeenCalledTimes(1);
    expect(result.tracks).toHaveLength(2);
  });

  // TC-11-04: max 2 replacement rounds enforced
  it('stops after 2 replacement rounds even if tracks still unresolved', async () => {
    const manyTracks = Array.from({ length: 3 }, (_, i) =>
      makeTrack(`Artist${i}`, `Track${i}`),
    );
    mockPromptParser.parsePrompt.mockResolvedValue({ ...BRIEF_PARAMS, tracks: manyTracks });
    // All tracks always fail to resolve
    mockSearch.findTrackId.mockResolvedValue(null);
    // Replacements also fail
    mockPromptParser.requestReplacements.mockResolvedValue([
      makeTrack('ReplacementArtist', 'ReplacementTrack'),
    ]);

    await service.run(1, 'test', 50);

    expect(mockPromptParser.requestReplacements).toHaveBeenCalledTimes(2);
  });

  // TC-11-05: belowMinimum: true when < 15 tracks resolved after all rounds
  it('returns belowMinimum: true when final resolved count < 15', async () => {
    mockPromptParser.parsePrompt.mockResolvedValue(BRIEF_PARAMS); // only 2 tracks
    mockSearch.findTrackId.mockResolvedValue('id-1');

    const result = await service.run(1, 'test', 50);

    expect(result.belowMinimum).toBe(true);
  });

  // TC-11-06: belowMinimum: false when >= 15 tracks resolved
  it('returns belowMinimum: false when >= 15 tracks resolved', async () => {
    const tracks = Array.from({ length: 15 }, (_, i) => makeTrack(`Artist${i}`, `Track${i}`));
    mockPromptParser.parsePrompt.mockResolvedValue({ ...BRIEF_PARAMS, tracks });
    mockSearch.findTrackId.mockResolvedValue('some-id');

    const result = await service.run(1, 'test', 50);

    expect(result.belowMinimum).toBe(false);
    expect(result.tracks).toHaveLength(15);
  });
});
