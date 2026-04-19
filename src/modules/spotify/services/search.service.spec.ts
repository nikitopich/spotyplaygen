import { Test, TestingModule } from '@nestjs/testing';
import { SearchService } from './search.service';
import { SpotifyClientService } from '../spotify-client.service';

const mockSpotifyClient = { get: jest.fn() };

describe('SearchService', () => {
  let service: SearchService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SearchService,
        { provide: SpotifyClientService, useValue: mockSpotifyClient },
      ],
    }).compile();
    service = module.get(SearchService);
  });

  describe('findArtistId', () => {
    // TC-07-01: returns spotifyId from first result
    it('returns id of first artist result', async () => {
      mockSpotifyClient.get.mockResolvedValue({
        artists: { items: [{ id: 'artist-123', uri: 'spotify:artist:artist-123' }] },
      });

      const result = await service.findArtistId(1, 'Radiohead');

      expect(result).toBe('artist-123');
      expect(mockSpotifyClient.get).toHaveBeenCalledWith(
        1,
        '/search',
        expect.objectContaining({
          q: 'artist:"Radiohead"',
          type: 'artist',
          limit: 1,
        }),
      );
    });

    // TC-07-02: returns null on 0 results (not throws)
    it('returns null when no artists found', async () => {
      mockSpotifyClient.get.mockResolvedValue({ artists: { items: [] } });

      const result = await service.findArtistId(1, 'NoSuchArtistXYZ');

      expect(result).toBeNull();
    });
  });

  describe('findTrackId', () => {
    // TC-07-03: returns spotifyId from first result
    it('returns id of first track result', async () => {
      mockSpotifyClient.get.mockResolvedValue({
        tracks: { items: [{ id: 'track-456', uri: 'spotify:track:track-456' }] },
      });

      const result = await service.findTrackId(1, 'Radiohead', 'Creep');

      expect(result).toBe('track-456');
      expect(mockSpotifyClient.get).toHaveBeenCalledWith(
        1,
        '/search',
        expect.objectContaining({
          q: 'track:"Creep" artist:"Radiohead"',
          type: 'track',
          limit: 1,
        }),
      );
    });

    // TC-07-04: returns null on 0 results (not throws)
    it('returns null when no tracks found', async () => {
      mockSpotifyClient.get.mockResolvedValue({ tracks: { items: [] } });

      const result = await service.findTrackId(1, 'Nobody', 'NothingHere');

      expect(result).toBeNull();
    });
  });
});