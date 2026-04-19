import { Module } from '@nestjs/common';
import { TelegrafModule } from 'nestjs-telegraf';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { StartCommand } from './commands/start.command';
import { GenerateCommand } from './commands/generate.command';
import { ConnectCommand } from './commands/connect.command';
import { DisconnectCommand } from './commands/disconnect.command';
import { MessageHandler } from './handlers/message.handler';
import { CallbackHandler } from './handlers/callback.handler';
import { PendingPlaylistService } from './services/pending-playlist.service';
import { SpotifyModule } from '../spotify/spotify.module';
import { ClaudeModule } from '../claude/claude.module';
import { GenerationModule } from '../generation/generation.module';

@Module({
  imports: [
    TelegrafModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        token: config.getOrThrow<string>('TELEGRAM_BOT_TOKEN'),
      }),
      inject: [ConfigService],
    }),
    SpotifyModule,
    ClaudeModule,
    GenerationModule,
  ],
  providers: [
    StartCommand,
    GenerateCommand,
    ConnectCommand,
    DisconnectCommand,
    MessageHandler,
    CallbackHandler,
    PendingPlaylistService,
  ],
})
export class BotModule {}
