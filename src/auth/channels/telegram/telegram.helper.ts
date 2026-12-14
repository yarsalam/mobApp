import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class TelegramHelper {
  private readonly logger = new Logger(TelegramHelper.name);
  private readonly botToken = process.env.TELEGRAM_BOT_TOKEN;

  async sendTelegramMessage(
    chatId: number | string,
    code: string,
  ): Promise<boolean> {
    try {
      await axios.post(
        `https://api.telegram.org/bot${this.botToken}/sendMessage`,
        { chat_id: chatId, text: `کد تایید شما: ${code}` },
      );
      return true;
    } catch (err: unknown) {
      this.logger.error('Telegram send failed; sensitive details suppressed');
      return false;
    }
  }
}
