import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TokenBlacklistService {
  private readonly logger = new Logger(TokenBlacklistService.name);

  constructor(private readonly prisma: PrismaService) {}

  async isBlacklisted(key: string): Promise<boolean> {
    const row = await this.prisma.tokenBlacklist.findFirst({
      where: { jti: key, expiresAt: { gt: new Date() } },
      select: { jti: true },
    });
    return row !== null;
  }

  async blacklist(key: string, expiresAt: Date): Promise<void> {
    await this.prisma.tokenBlacklist.upsert({
      where: { jti: key },
      create: { jti: key, expiresAt },
      update: { expiresAt },
    });
  }

  @Cron('0 3 * * *')
  async purgeExpired(): Promise<void> {
    const result = await this.prisma.tokenBlacklist.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    this.logger.log(`Purged ${result.count} expired blacklist entries`);
  }
}
