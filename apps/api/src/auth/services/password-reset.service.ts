import { Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { createHash, randomBytes } from 'crypto';
import * as bcrypt from 'bcryptjs';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type { Prisma } from '@prisma/client';
import type { EnvConfig } from '../../config/env.validation';

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  private readonly transporter: Transporter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig>,
    private readonly idGen: IdGeneratorService,
  ) {
    // Created once — SMTP keep-alive and connection pooling require a shared transporter
    this.transporter = nodemailer.createTransport({
      host: configService.get('SMTP_HOST', { infer: true }),
      port: configService.get('SMTP_PORT', { infer: true }),
      auth: {
        user: configService.get('SMTP_USER', { infer: true }),
        pass: configService.get('SMTP_PASS', { infer: true }),
      },
    });
  }

  private async sendResetEmail(email: string, resetUrl: string): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.configService.get('MAIL_FROM', { infer: true }),
        to: email,
        subject: 'Reset your password',
        text: `Reset your password: ${resetUrl}\n\nThis link expires in 1 hour.`,
        html: `<p>Click <a href="${resetUrl}">here</a> to reset your password.</p><p>This link expires in 1 hour.</p>`,
      });
    } catch (err) {
      this.logger.error(`Failed to send password reset email to ${email}`, err);
    }
  }

  private async issueResetToken(email: string, userType: 'employee' | 'admin'): Promise<string> {
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 3_600_000); // 1 hour

    await this.prisma.passwordResetToken.upsert({
      where: { email_userType: { email, userType } },
      update: { tokenHash, expiresAt },
      create: { id: this.idGen.generate(), email, userType, tokenHash, expiresAt },
    });

    return rawToken;
  }

  async forgotPassword(email: string): Promise<void> {
    const employee = await this.prisma.employee.findUnique({ where: { email } });
    if (!employee) return; // silent — prevents user enumeration

    const rawToken = await this.issueResetToken(email, 'employee');
    const frontendUrl = this.configService.get('FRONTEND_URL', { infer: true });
    await this.sendResetEmail(email, `${frontendUrl}/portal/reset-password?token=${rawToken}`);
  }

  async forgotPasswordAdmin(email: string): Promise<void> {
    const admin = await this.prisma.admin.findUnique({ where: { email } });
    if (!admin) return; // silent — prevents user enumeration

    const rawToken = await this.issueResetToken(email, 'admin');
    const frontendUrl = this.configService.get('FRONTEND_URL', { infer: true });
    await this.sendResetEmail(email, `${frontendUrl}/reset-password?token=${rawToken}`);
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });

    if (!record || record.expiresAt < new Date() || record.userType !== 'employee') {
      throw new UnprocessableEntityException({ messageKey: 'auth.invalid_or_expired_reset_token' });
    }

    const employee = await this.prisma.employee.findUnique({ where: { email: record.email } });
    if (!employee) {
      throw new UnprocessableEntityException({ messageKey: 'auth.invalid_or_expired_reset_token' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.employee.update({ where: { id: employee.id }, data: { password: passwordHash } });
      await tx.passwordResetToken.delete({ where: { tokenHash } });
      await tx.refreshToken.updateMany({
        where: { userId: employee.id, userType: 'employee', revoked: false },
        data: { revoked: true },
      });
    });
  }

  async resetPasswordAdmin(token: string, newPassword: string): Promise<void> {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });

    if (!record || record.expiresAt < new Date() || record.userType !== 'admin') {
      throw new UnprocessableEntityException({ messageKey: 'auth.invalid_or_expired_reset_token' });
    }

    const admin = await this.prisma.admin.findUnique({ where: { email: record.email } });
    if (!admin) {
      throw new UnprocessableEntityException({ messageKey: 'auth.invalid_or_expired_reset_token' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.admin.update({ where: { id: admin.id }, data: { password: passwordHash } });
      await tx.passwordResetToken.delete({ where: { tokenHash } });
      await tx.refreshToken.updateMany({
        where: { userId: admin.id, userType: 'admin', revoked: false },
        data: { revoked: true },
      });
    });
  }
}
