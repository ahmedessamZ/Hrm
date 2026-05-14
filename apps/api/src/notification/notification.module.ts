import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationController } from './notification.controller';
import { NotificationEmployeeController } from './notification-employee.controller';
import { DeviceTokenController } from './device-token.controller';
import { NotificationBroadcastService } from './notification-broadcast.service';
import { NotificationService } from './notification.service';
import { DeviceTokenService } from './device-token.service';
import { FcmService } from './fcm.service';

@Module({
  imports: [PrismaModule],
  controllers: [
    NotificationController,
    NotificationEmployeeController,
    DeviceTokenController,
  ],
  providers: [
    NotificationBroadcastService,
    NotificationService,
    DeviceTokenService,
    FcmService,
  ],
  exports: [NotificationService],
})
export class NotificationModule {}
