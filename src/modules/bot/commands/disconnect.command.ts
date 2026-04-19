import { Command, Ctx, Update } from 'nestjs-telegraf';
import { Context } from 'telegraf';
import { OAuthService } from '../../spotify/services/oauth.service';

@Update()
export class DisconnectCommand {
  constructor(private readonly oauthService: OAuthService) {}

  @Command('disconnect')
  async onDisconnect(@Ctx() ctx: Context) {
    const userId = ctx.from?.id;
    if (!userId) return;

    this.oauthService.removeTokens(userId);
    await ctx.reply('✅ Spotify отключён. Используй /connect чтобы подключиться снова.');
  }
}
