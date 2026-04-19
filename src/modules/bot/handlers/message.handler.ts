import { On, Ctx, Update } from 'nestjs-telegraf';
import { Context } from 'telegraf';

@Update()
export class MessageHandler {
  @On('text')
  async onText(@Ctx() ctx: Context) {
    const text = (ctx.message as { text?: string })?.text ?? '';
    if (text.startsWith('/')) return;

    await ctx.reply('Используй /generate <описание плейлиста>');
  }
}
