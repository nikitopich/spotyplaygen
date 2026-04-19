import { Command, Ctx, Start, Update } from 'nestjs-telegraf';
import { Context } from 'telegraf';

@Update()
export class StartCommand {
  @Start()
  async onStart(@Ctx() ctx: Context) {
    await ctx.reply(
      'Привет! Я генерирую Spotify плейлисты по твоему описанию 🎵\n\n' +
      'Команды:\n' +
      '/connect — Подключить Spotify аккаунт\n' +
      '/generate <описание> — Сгенерировать плейлист\n' +
      '/disconnect — Отключить Spotify аккаунт',
    );
  }
}