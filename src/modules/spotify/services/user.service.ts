import { Injectable } from '@nestjs/common';
import { SpotifyClientService } from '../spotify-client.service';
import { SpotifyUser } from '../../../shared/interfaces/spotify.interfaces';

@Injectable()
export class UserService {
  constructor(private readonly spotifyClient: SpotifyClientService) {}

  async getUser(telegramUserId: number): Promise<SpotifyUser> {
    const data = await this.spotifyClient.get<{ id: string; display_name: string }>(
      telegramUserId,
      '/me',
    );
    return { id: data.id, displayName: data.display_name };
  }
}