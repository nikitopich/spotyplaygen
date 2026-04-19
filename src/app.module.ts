import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateConfig } from './config/config.module';
import { BotModule } from './modules/bot/bot.module';
import { SpotifyModule } from './modules/spotify/spotify.module';
import { ClaudeModule } from './modules/claude/claude.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateConfig }),
    BotModule,
    SpotifyModule,
    ClaudeModule,
  ],
})
export class AppModule {}