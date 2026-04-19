import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PromptParserService } from './prompt-parser.service';
import { ClaudeParseError } from '../../../shared/errors/claude.errors';
import {
  VibeGenerationParams,
  BriefGenerationParams,
} from '../../../shared/interfaces/generation.interfaces';

const mockCreate = jest.fn();

jest.mock('@anthropic-ai/sdk', () => ({
  default: jest.fn().mockImplementation(() => ({
    messages: { create: mockCreate },
  })),
}));

const mockConfig = { getOrThrow: jest.fn().mockReturnValue('test-api-key') };

function textResponse(json: unknown) {
  return { content: [{ type: 'text', text: JSON.stringify(json) }] };
}

const VIBE_RESPONSE: VibeGenerationParams = {
  mode: 'vibe',
  playlist_name: 'Morning Jazz',
  seed_genres: ['jazz'],
  limit: 50,
};

const BRIEF_RESPONSE: BriefGenerationParams = {
  mode: 'brief',
  playlist_name: 'Post-Punk Collection',
  needs_web_search: false,
  reasoning: 'Selected based on brief',
  tracks: [{ artist: 'Joy Division', track: 'Atmosphere', reason: 'Essential' }],
};

describe('PromptParserService', () => {
  let service: PromptParserService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PromptParserService,
        { provide: ConfigService, useValue: mockConfig },
      ],
    }).compile();
    service = module.get(PromptParserService);
  });

  // TC-09-01: returns VibeGenerationParams when mode === 'vibe'
  it('returns VibeGenerationParams when Claude returns mode: vibe', async () => {
    mockCreate.mockResolvedValue(textResponse(VIBE_RESPONSE));

    const result = await service.parsePrompt('upbeat jazz for morning coffee', 50);

    expect(result.mode).toBe('vibe');
    expect((result as VibeGenerationParams).seed_genres).toEqual(['jazz']);
  });

  // TC-09-02: returns BriefGenerationParams when mode === 'brief'
  it('returns BriefGenerationParams when Claude returns mode: brief', async () => {
    mockCreate.mockResolvedValue(textResponse(BRIEF_RESPONSE));

    const result = await service.parsePrompt('post-punk with dark energy', 50);

    expect(result.mode).toBe('brief');
    expect((result as BriefGenerationParams).tracks).toHaveLength(1);
  });

  // TC-09-03: throws ClaudeParseError on invalid JSON
  it('throws ClaudeParseError when Claude returns non-JSON text', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: 'Sorry, I cannot help with that.' }],
    });

    await expect(service.parsePrompt('test', 50)).rejects.toThrow(ClaudeParseError);
  });

  // TC-09-04: throws ClaudeParseError when mode field is missing
  it('throws ClaudeParseError when JSON has no mode field', async () => {
    mockCreate.mockResolvedValue(textResponse({ seed_genres: ['pop'] }));

    await expect(service.parsePrompt('test', 50)).rejects.toThrow(ClaudeParseError);
  });

  // TC-09-05: requestReplacements returns parsed BriefTrack[]
  it('requestReplacements returns correctly parsed BriefTrack list', async () => {
    const replacements = [
      { artist: 'The Cure', track: 'Lovesong', reason: 'Replacement for unavailable track' },
    ];
    mockCreate.mockResolvedValue(textResponse(replacements));

    const result = await service.requestReplacements(['Joy Division - Atmosphere'], 'dark post-punk');

    expect(result).toEqual(replacements);
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  // TC-09-06: makes second call with web_search tool when needs_web_search: true
  it('re-calls Claude with web_search_20250305 tool when needs_web_search is true', async () => {
    const firstResponse: BriefGenerationParams = { ...BRIEF_RESPONSE, needs_web_search: true };
    const secondResponse: BriefGenerationParams = {
      ...BRIEF_RESPONSE,
      needs_web_search: false,
      tracks: [
        { artist: 'The Cure', track: 'Lovesong', reason: 'Found via web search' },
        { artist: 'Joy Division', track: 'Atmosphere', reason: 'Essential' },
      ],
    };

    mockCreate
      .mockResolvedValueOnce(textResponse(firstResponse))
      .mockResolvedValueOnce(textResponse(secondResponse));

    const result = await service.parsePrompt('obscure 80s post-punk', 50);

    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(mockCreate).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        tools: expect.arrayContaining([
          expect.objectContaining({ type: 'web_search_20250305' }),
        ]),
      }),
    );
    expect((result as BriefGenerationParams).tracks).toHaveLength(2);
  });
});
