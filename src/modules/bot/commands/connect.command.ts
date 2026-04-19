import { Command, Ctx, Update } from 'nestjs-telegraf';
import { Context } from 'telegraf';
import { OAuthService } from '../../spotify/services/oauth.service';

@Update()
export class ConnectCommand {
  constructor(private readonly oauthService: OAuthService) {}

  @Command('connect')
  async onConnect(@Ctx() ctx: Context) {
    const userId = ctx.from?.id;
    if (!userId) return;

    const url = this.oauthService.buildAuthUrl(userId);
    await ctx.reply('Подключи свой Spotify аккаунт:', {
      reply_markup: {
        inline_keyboard: [[{ text: '🎵 Подключить Spotify', url }]],
      },
    });
  }
}
