import { Test, TestingModule } from '@nestjs/testing';
import { GenerateCommand } from './generate.command';
import { OAuthService } from '../../spotify/services/oauth.service';
import { PromptParserService } from '../../claude/services/prompt-parser.service';
import { VibePipelineService } from '../../generation/services/vibe-pipeline.service';
import { BriefPipelineService } from '../../generation/services/brief-pipeline.service';
import { PendingPlaylistService } from '../services/pending-playlist.service';
import { ResolvedTrack, VibeGenerationParams } from '../../../shared/interfaces/generation.interfaces';
import { NoTracksFoundError } from '../../../shared/errors/generation.errors';

const mockOAuth = { isConnected: jest.fn() };
const mockPromptParser = { parsePrompt: jest.fn() };
const mockVibePipeline = { run: jest.fn() };
const mockBriefPipeline = { run: jest.fn() };
const mockPending = { set: jest.fn(), get: jest.fn(), delete: jest.fn() };

function makeCtx(text: string) {
  return {
    from: { id: 42 },
    message: { text },
    reply: jest.fn(),
    sendChatAction: jest.fn(),
  };
}

function makeTracks(n: number): ResolvedTrack[] {
  return Array.from({ length: n }, (_, i) => ({
    spotifyId: `id-${i}`,
    uri: `spotify:track:id-${i}`,
    name: `Track ${i}`,
    artist: `Artist ${i}`,
  }));
}

const VIBE_PARAMS: VibeGenerationParams = {
  mode: 'vibe',
  playlist_name: 'Morning Jazz',
  seed_genres: ['jazz'],
  limit: 50,
};

describe('GenerateCommand', () => {
  let command: GenerateCommand;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GenerateCommand,
        { provide: OAuthService, useValue: mockOAuth },
        { provide: PromptParserService, useValue: mockPromptParser },
        { provide: VibePipelineService, useValue: mockVibePipeline },
        { provide: BriefPipelineService, useValue: mockBriefPipeline },
        { provide: PendingPlaylistService, useValue: mockPending },
      ],
    }).compile();
    command = module.get(GenerateCommand);
  });

  // TC-15-01: guard — not connected
  it('replies with /connect prompt when user is not connected', async () => {
    mockOAuth.isConnected.mockReturnValue(false);
    const ctx = makeCtx('/generate upbeat jazz');

    await command.onGenerate(ctx as never);

    expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('/connect'));
    expect(mockVibePipeline.run).not.toHaveBeenCalled();
  });

  // TC-15-02: sends typing indicator before processing
  it('sends typing action before calling pipeline', async () => {
    mockOAuth.isConnected.mockReturnValue(true);
    mockPromptParser.parsePrompt.mockResolvedValue(VIBE_PARAMS);
    mockVibePipeline.run.mockResolvedValue(makeTracks(5));
    const ctx = makeCtx('/generate upbeat jazz');

    await command.onGenerate(ctx as never);

    expect(ctx.sendChatAction).toHaveBeenCalledWith('typing');
  });

  // TC-15-03: preview shows first 15 tracks + "...and N more"
  it('shows first 15 tracks and remaining count in preview', async () => {
    mockOAuth.isConnected.mockReturnValue(true);
    mockPromptParser.parsePrompt.mockResolvedValue(VIBE_PARAMS);
    mockVibePipeline.run.mockResolvedValue(makeTracks(20));
    const ctx = makeCtx('/generate upbeat jazz');

    await command.onGenerate(ctx as never);

    const replyCall = ctx.reply.mock.calls[0][0] as string;
    expect(replyCall).toContain('Track 14');      // 15th track (0-indexed)
    expect(replyCall).not.toContain('Track 15');  // 16th should be hidden
    expect(replyCall).toContain('5');              // "...and 5 more"
  });

  // TC-15-04: stores result in PendingPlaylistService
  it('stores generated playlist in PendingPlaylistService', async () => {
    mockOAuth.isConnected.mockReturnValue(true);
    mockPromptParser.parsePrompt.mockResolvedValue(VIBE_PARAMS);
    const tracks = makeTracks(5);
    mockVibePipeline.run.mockResolvedValue(tracks);
    const ctx = makeCtx('/generate upbeat jazz');

    await command.onGenerate(ctx as never);

    expect(mockPending.set).toHaveBeenCalledWith(
      42,
      expect.objectContaining({ name: 'Morning Jazz', tracks }),
    );
  });

  // TC-15-05: NoTracksFoundError → user-friendly message
  it('replies with friendly message when no tracks found', async () => {
    mockOAuth.isConnected.mockReturnValue(true);
    mockPromptParser.parsePrompt.mockResolvedValue(VIBE_PARAMS);
    mockVibePipeline.run.mockRejectedValue(new NoTracksFoundError());
    const ctx = makeCtx('/generate upbeat jazz');

    await command.onGenerate(ctx as never);

    expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining('не нашёл'));
  });
});
