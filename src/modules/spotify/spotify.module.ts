import { Module } from '@nestjs/common';
import { OAuthService } from './services/oauth.service';
import { UserService } from './services/user.service';
import { RecommendationsService } from './services/recommendations.service';
import { PlaylistService } from './services/playlist.service';
import { SearchService } from './services/search.service';
import { SpotifyClientService } from './spotify-client.service';
import { OAuthController } from './oauth.controller';

@Module({
  controllers: [OAuthController],
  providers: [
    OAuthService,
    SpotifyClientService,
    UserService,
    RecommendationsService,
    PlaylistService,
    SearchService,
  ],
  exports: [
    OAuthService,
    SpotifyClientService,
    UserService,
    RecommendationsService,
    PlaylistService,
    SearchService,
  ],
})
export class SpotifyModule {}
