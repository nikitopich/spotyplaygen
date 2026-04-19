import { Test, TestingModule } from '@nestjs/testing';
import { PlaylistService } from './playlist.service';
import { SpotifyClientService } from '../spotify-client.service';
import { ResolvedTrack } from '../../../shared/interfaces/generation.interfaces';

const mockSpotifyClient = { post: jest.fn() };

function makeTracks(count: number): ResolvedTrack[] {
  return Array.from({ length: count }, (_, i) => ({
    spotifyId: `id-${i}`,
    uri: `spotify:track:id-${i}`,
    name: `Track ${i}`,
    artist: 'Artist',
  }));
}

describe('PlaylistService', () => {
  let service: PlaylistService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlaylistService,
        { provide: SpotifyClientService, useValue: mockSpotifyClient },
      ],
    }).compile();
    service = module.get(PlaylistService);
  });

  // TC-08-01: returns correct playlistUrl format
  it('returns playlistUrl in https://open.spotify.com/playlist/{id} format', async () => {
    mockSpotifyClient.post
      .mockResolvedValueOnce({ id: 'pl-abc', external_urls: { spotify: 'https://open.spotify.com/playlist/pl-abc' } })
      .mockResolvedValueOnce({});

    const result = await service.createPlaylist(1, 'user-1', 'My Playlist', makeTracks(1));

    expect(result).toEqual({ id: 'pl-abc', url: 'https://open.spotify.com/playlist/pl-abc' });
  });

  // TC-08-02: single batch when tracks <= 100
  it('sends one POST /tracks call for <= 100 tracks', async () => {
    mockSpotifyClient.post
      .mockResolvedValueOnce({ id: 'pl-1', external_urls: { spotify: 'https://open.spotify.com/playlist/pl-1' } })
      .mockResolvedValueOnce({});

    await service.createPlaylist(1, 'user-1', 'My Playlist', makeTracks(100));

    // 1 create + 1 add-tracks
    expect(mockSpotifyClient.post).toHaveBeenCalledTimes(2);
  });

  // TC-08-03: batches >100 tracks into multiple POST calls
  it('sends two POST /tracks calls for 101 tracks', async () => {
    mockSpotifyClient.post
      .mockResolvedValueOnce({ id: 'pl-2', external_urls: { spotify: 'https://open.spotify.com/playlist/pl-2' } })
      .mockResolvedValue({});

    await service.createPlaylist(1, 'user-1', 'Big Playlist', makeTracks(101));

    // 1 create + 2 add-tracks batches
    expect(mockSpotifyClient.post).toHaveBeenCalledTimes(3);
  });

  // TC-08-04: creates playlist with correct name
  it('creates playlist with the given name', async () => {
    mockSpotifyClient.post
      .mockResolvedValueOnce({ id: 'pl-3', external_urls: { spotify: 'https://open.spotify.com/playlist/pl-3' } })
      .mockResolvedValueOnce({});

    await service.createPlaylist(1, 'user-42', 'Chill Vibes', makeTracks(1));

    expect(mockSpotifyClient.post).toHaveBeenNthCalledWith(
      1,
      1,
      '/users/user-42/playlists',
      expect.objectContaining({ name: 'Chill Vibes' }),
    );
  });
});