import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  async sendWelcomeEmail(to: string, tempPassword: string): Promise<void> {
    this.logger.log(
      `[STUB] Welcome email → ${to} | tempPassword: ${tempPassword}`,
    );
  }

  async sendStageChangeEmail(to: string, subject: string, _body: string): Promise<void> {
    this.logger.log(`[STUB] Stage change email → ${to} | subject: ${subject}`);
  }
}
