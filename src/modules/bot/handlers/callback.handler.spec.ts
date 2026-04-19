import { Test, TestingModule } from '@nestjs/testing';
import { CallbackHandler } from './callback.handler';
import { PendingPlaylistService } from '../services/pending-playlist.service';
import { UserService } from '../../spotify/services/user.service';
import { PlaylistService } from '../../spotify/services/playlist.service';
import { SpotifyAuthExpiredError } from '../../../shared/errors/spotify.errors';
import { PendingPlaylist } from '../../../shared/interfaces/generation.interfaces';

const mockPending = { get: jest.fn(), delete: jest.fn() };
const mockUser = { getUser: jest.fn() };
const mockPlaylist = { createPlaylist: jest.fn() };

const PLAYLIST: PendingPlaylist = {
  name: 'Test Playlist',
  tracks: [{ spotifyId: '1', uri: 'spotify:track:1', name: 'Song', artist: 'Artist' }],
  expiresAt: Date.now() + 300_000,
};

function makeCtx(data: string) {
  return {
    from: { id: 42 },
    callbackQuery: { data },
    editMessageText: jest.fn(),
    answerCbQuery: jest.fn(),
    reply: jest.fn(),
  };
}

describe('CallbackHandler', () => {
  let handler: CallbackHandler;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CallbackHandler,
        { provide: PendingPlaylistService, useValue: mockPending },
        { provide: UserService, useValue: mockUser },
        { provide: PlaylistService, useValue: mockPlaylist },
      ],
    }).compile();
    handler = module.get(CallbackHandler);
  });

  // TC-16-01: confirm — expired pending → reply with stale message
  it('replies with stale message when no pending playlist found', async () => {
    mockPending.get.mockReturnValue(undefined);
    const ctx = makeCtx('confirm_playlist');

    await handler.onCallback(ctx as never);

    expect(ctx.editMessageText).toHaveBeenCalledWith(
      expect.stringContaining('устарел'),
    );
    expect(mockPlaylist.createPlaylist).not.toHaveBeenCalled();
  });

  // TC-16-02: confirm — creates playlist and edits message with URL
  it('creates playlist and edits message with URL on confirm', async () => {
    mockPending.get.mockReturnValue(PLAYLIST);
    mockUser.getUser.mockResolvedValue({ id: 'spotify-user-1', displayName: 'Test' });
    mockPlaylist.createPlaylist.mockResolvedValue({
      id: 'pl-123',
      url: 'https://open.spotify.com/playlist/pl-123',
    });
    const ctx = makeCtx('confirm_playlist');

    await handler.onCallback(ctx as never);

    expect(ctx.editMessageText).toHaveBeenCalledWith(
      expect.stringContaining('https://open.spotify.com/playlist/pl-123'),
    );
    expect(mockPending.delete).toHaveBeenCalledWith(42);
  });

  // TC-16-03: cancel — edits message and deletes pending
  it('edits message and deletes pending on cancel', async () => {
    const ctx = makeCtx('cancel_playlist');

    await handler.onCallback(ctx as never);

    expect(ctx.editMessageText).toHaveBeenCalledWith('Ок, плейлист не создан.');
    expect(mockPending.delete).toHaveBeenCalledWith(42);
  });

  // TC-16-04: SpotifyAuthExpiredError → prompt to /connect
  it('prompts /connect when Spotify token expired', async () => {
    mockPending.get.mockReturnValue(PLAYLIST);
    mockUser.getUser.mockRejectedValue(new SpotifyAuthExpiredError(42));
    const ctx = makeCtx('confirm_playlist');

    await handler.onCallback(ctx as never);

    expect(ctx.editMessageText).toHaveBeenCalledWith(
      expect.stringContaining('/connect'),
    );
  });
});
