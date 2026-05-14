import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { MailService } from '../../mail/mail.service';

export interface StageChangedEvent {
  applicationId: string;
  applicantEmail: string;
  applicantName: string;
  jobTitle: string;
  stageName: string;
  emailSubject: string;
  emailBody: string;
}

@Injectable()
export class RecruitmentEmailService {
  private readonly logger = new Logger(RecruitmentEmailService.name);

  constructor(private readonly mailService: MailService) {}

  @OnEvent('recruitment.stage_changed')
  async handleStageChanged(payload: StageChangedEvent): Promise<void> {
    try {
      const companyName = process.env['APP_NAME'] ?? 'Our Company';

      const subject = payload.emailSubject
        .replace(/\{\{applicant_name\}\}/g, payload.applicantName)
        .replace(/\{\{job_title\}\}/g, payload.jobTitle)
        .replace(/\{\{stage_name\}\}/g, payload.stageName)
        .replace(/\{\{company_name\}\}/g, companyName);

      const body = payload.emailBody
        .replace(/\{\{applicant_name\}\}/g, payload.applicantName)
        .replace(/\{\{job_title\}\}/g, payload.jobTitle)
        .replace(/\{\{stage_name\}\}/g, payload.stageName)
        .replace(/\{\{company_name\}\}/g, companyName);

      await this.mailService.sendStageChangeEmail(payload.applicantEmail, subject, body);
    } catch (err) {
      this.logger.error(
        `Failed to send stage change email for application ${payload.applicationId}: ${(err as Error).message}`,
      );
    }
  }
}
