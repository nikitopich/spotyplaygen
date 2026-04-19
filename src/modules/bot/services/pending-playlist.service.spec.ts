import { Test, TestingModule } from '@nestjs/testing';
import { PendingPlaylistService } from './pending-playlist.service';
import { PendingPlaylist } from '../../../shared/interfaces/generation.interfaces';

const PLAYLIST: PendingPlaylist = {
  name: 'Test Playlist',
  tracks: [{ spotifyId: '1', uri: 'spotify:track:1', name: 'Song', artist: 'Artist' }],
  expiresAt: Date.now() + 300_000,
};

describe('PendingPlaylistService', () => {
  let service: PendingPlaylistService;

  beforeEach(async () => {
    jest.useFakeTimers();
    const module: TestingModule = await Test.createTestingModule({
      providers: [PendingPlaylistService],
    }).compile();
    service = module.get(PendingPlaylistService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // TC-13-01: set/get round-trip
  it('returns stored playlist via get', () => {
    service.set(1, PLAYLIST);
    expect(service.get(1)).toEqual(PLAYLIST);
  });

  // TC-13-02: delete removes entry
  it('returns undefined after delete', () => {
    service.set(1, PLAYLIST);
    service.delete(1);
    expect(service.get(1)).toBeUndefined();
  });

  // TC-13-03: entry auto-expires after 5 minutes
  it('auto-deletes entry after 5 minutes', () => {
    service.set(1, PLAYLIST);

    jest.advanceTimersByTime(5 * 60 * 1000);

    expect(service.get(1)).toBeUndefined();
  });

  // TC-13-04: get returns undefined for unknown userId
  it('returns undefined for unknown userId', () => {
    expect(service.get(999)).toBeUndefined();
  });
});
