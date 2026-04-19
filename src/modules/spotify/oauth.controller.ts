import { BadRequestException, Controller, Get, Inject, Query } from '@nestjs/common';
import { InjectBot } from 'nestjs-telegraf';
import { Telegraf } from 'telegraf';
import { OAuthService } from './services/oauth.service';

@Controller()
export class OAuthController {
  constructor(
    private readonly oauthService: OAuthService,
    @InjectBot() private readonly bot: Telegraf,
  ) {}

  @Get('/auth/callback')
  async callback(@Query() query: { code: string; state: string }): Promise<string> {
    const telegramUserId = Number(query.state);
    if (!Number.isInteger(telegramUserId) || isNaN(telegramUserId)) {
      throw new BadRequestException('Invalid state parameter');
    }

    await this.oauthService.exchangeCode(query.code, telegramUserId);

    await this.bot.telegram.sendMessage(
      telegramUserId,
      '✅ Spotify подключён! Теперь можешь генерировать плейлисты /generate',
    );

    return 'Spotify connected! You can close this tab.';
  }
}
