import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DevicePlatform } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { RegisterDeviceTokenDto } from '@hrm/dto';

@Injectable()
export class DeviceTokenService {
  private readonly logger = new Logger(DeviceTokenService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async register(employeeId: string, dto: RegisterDeviceTokenDto) {
    const platform = dto.platform as DevicePlatform;
    try {
      return await this.prisma.deviceToken.upsert({
        where: { employeeId_platform: { employeeId, platform } },
        create: { id: this.idGen.generate(), employeeId, token: dto.token, platform },
        update: { token: dto.token, updatedAt: new Date() },
      });
    } catch (err: any) {
      // Token is already registered to a different employee (shared device re-login).
      // Delete the stale record and re-upsert for the current employee.
      if (err?.code === 'P2002' && (err?.meta?.target as string[])?.includes('token')) {
        await this.prisma.deviceToken.deleteMany({ where: { token: dto.token } });
        return this.prisma.deviceToken.upsert({
          where: { employeeId_platform: { employeeId, platform } },
          create: { id: this.idGen.generate(), employeeId, token: dto.token, platform },
          update: { token: dto.token, updatedAt: new Date() },
        });
      }
      throw err;
    }
  }

  async remove(employeeId: string, platform: DevicePlatform): Promise<void> {
    const result = await this.prisma.deviceToken.deleteMany({
      where: { employeeId, platform },
    });

    if (result.count === 0) {
      throw new NotFoundException({ messageKey: 'notification.device_token_not_found' });
    }
  }

  @Cron('0 3 * * *')
  async cleanupStaleTokens(): Promise<void> {
    try {
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

      const result = await this.prisma.deviceToken.deleteMany({
        where: {
          OR: [
            { lastUsedAt: { lt: ninetyDaysAgo } },
            { lastUsedAt: null, createdAt: { lt: ninetyDaysAgo } },
          ],
        },
      });

      this.logger.log(`Cleaned up ${result.count} stale device tokens`);
    } catch (err) {
      this.logger.error('Failed to clean up stale device tokens', err);
    }
  }
}
