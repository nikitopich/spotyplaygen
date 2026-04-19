import { Action, Ctx, Update } from 'nestjs-telegraf';
import { Context } from 'telegraf';
import { PendingPlaylistService } from '../services/pending-playlist.service';
import { UserService } from '../../spotify/services/user.service';
import { PlaylistService } from '../../spotify/services/playlist.service';
import { SpotifyAuthExpiredError } from '../../../shared/errors/spotify.errors';

@Update()
export class CallbackHandler {
  constructor(
    private readonly pendingPlaylist: PendingPlaylistService,
    private readonly userService: UserService,
    private readonly playlistService: PlaylistService,
  ) {}

  @Action('confirm_playlist')
  @Action('cancel_playlist')
  async onCallback(@Ctx() ctx: Context) {
    const userId = ctx.from?.id;
    if (!userId) return;

    const data = (ctx.callbackQuery as { data?: string })?.data;
    await (ctx as never as { answerCbQuery: () => Promise<void> }).answerCbQuery();

    if (data === 'cancel_playlist') {
      this.pendingPlaylist.delete(userId);
      await (ctx as never as { editMessageText: (t: string) => Promise<void> }).editMessageText(
        'Ок, плейлист не создан.',
      );
      return;
    }

    const pending = this.pendingPlaylist.get(userId);
    if (!pending) {
      await (ctx as never as { editMessageText: (t: string) => Promise<void> }).editMessageText(
        'Запрос устарел. Сгенерируй заново.',
      );
      return;
    }

    try {
      const user = await this.userService.getUser(userId);
      const playlist = await this.playlistService.createPlaylist(
        userId,
        user.id,
        pending.name,
        pending.tracks,
      );

      this.pendingPlaylist.delete(userId);
      await (ctx as never as { editMessageText: (t: string) => Promise<void> }).editMessageText(
        `✅ Плейлист создан: ${playlist.url} · ${pending.tracks.length} треков`,
      );
    } catch (err) {
      if (err instanceof SpotifyAuthExpiredError) {
        await (ctx as never as { editMessageText: (t: string) => Promise<void> }).editMessageText(
          'Токен Spotify истёк. Подключись снова: /connect',
        );
      } else {
        await (ctx as never as { editMessageText: (t: string) => Promise<void> }).editMessageText(
          'Что-то пошло не так. Попробуй ещё раз.',
        );
      }
    }
  }
}
