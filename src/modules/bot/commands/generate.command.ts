import { Command, Ctx, Update } from 'nestjs-telegraf';
import { Context } from 'telegraf';
import { OAuthService } from '../../spotify/services/oauth.service';
import { PromptParserService } from '../../claude/services/prompt-parser.service';
import { VibePipelineService } from '../../generation/services/vibe-pipeline.service';
import { BriefPipelineService } from '../../generation/services/brief-pipeline.service';
import { PendingPlaylistService } from '../services/pending-playlist.service';
import { ResolvedTrack, VibeGenerationParams } from '../../../shared/interfaces/generation.interfaces';
import { BriefPipelineResult } from '../../generation/services/brief-pipeline.service';
import { NoTracksFoundError } from '../../../shared/errors/generation.errors';

const PREVIEW_LIMIT = 15;
const DEFAULT_LIMIT = 50;

@Update()
export class GenerateCommand {
  constructor(
    private readonly oauthService: OAuthService,
    private readonly promptParser: PromptParserService,
    private readonly vibePipeline: VibePipelineService,
    private readonly briefPipeline: BriefPipelineService,
    private readonly pendingPlaylist: PendingPlaylistService,
  ) {}

  @Command('generate')
  async onGenerate(@Ctx() ctx: Context) {
    const userId = ctx.from?.id;
    if (!userId) return;

    if (!this.oauthService.isConnected(userId)) {
      await ctx.reply('Сначала подключи Spotify: /connect');
      return;
    }

    const text = (ctx.message as { text?: string })?.text ?? '';
    const prompt = text.replace(/^\/generate\s*/i, '').trim();

    if (!prompt) {
      await ctx.reply('Укажи описание плейлиста: /generate <описание>');
      return;
    }

    await ctx.sendChatAction('typing');

    try {
      const params = await this.promptParser.parsePrompt(prompt, DEFAULT_LIMIT);

      let tracks: ResolvedTrack[];
      let reasoning: string | undefined;
      let playlistName: string;
      let belowMinimum = false;

      if (params.mode === 'vibe') {
        tracks = await this.vibePipeline.run(userId, prompt, (params as VibeGenerationParams).limit);
        playlistName = (params as VibeGenerationParams).playlist_name;
      } else {
        const result: BriefPipelineResult = await this.briefPipeline.run(userId, prompt, DEFAULT_LIMIT);
        tracks = result.tracks;
        reasoning = result.reasoning;
        playlistName = result.playlistName;
        belowMinimum = result.belowMinimum;
      }

      this.pendingPlaylist.set(userId, {
        name: playlistName,
        tracks,
        reasoning,
        expiresAt: Date.now() + 5 * 60 * 1000,
      });

      const preview = this.buildPreview(playlistName, tracks, reasoning, belowMinimum);
      await ctx.reply(preview, {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '✓ Создать плейлист', callback_data: 'confirm_playlist' },
              { text: '✗ Отмена', callback_data: 'cancel_playlist' },
            ],
          ],
        },
      });
    } catch (err) {
      if (err instanceof NoTracksFoundError) {
        await ctx.reply('Spotify не нашёл треки для этого запроса. Попробуй переформулировать.');
      } else {
        await ctx.reply('Что-то пошло не так. Попробуй ещё раз.');
      }
    }
  }

  private buildPreview(
    name: string,
    tracks: ResolvedTrack[],
    reasoning: string | undefined,
    belowMinimum: boolean,
  ): string {
    const shown = tracks.slice(0, PREVIEW_LIMIT);
    const remaining = tracks.length - shown.length;

    let text = `🎵 *${name}*\n\n`;
    text += shown.map((t, i) => `${i + 1}. ${t.artist} — ${t.name}`).join('\n');

    if (remaining > 0) {
      text += `\n_...и ещё ${remaining} треков_`;
    }

    if (reasoning) {
      text += `\n\n_${reasoning}_`;
    }

    if (belowMinimum) {
      text += `\n\n⚠️ Найдено только ${tracks.length} треков — нишевый запрос. Создать плейлист?`;
    }

    return text;
  }
}
