import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { HolidayModule } from '../holiday/holiday.module';
import { AttendanceModule } from '../attendance/attendance.module';
import { NotificationModule } from '../notification/notification.module';
import { HolidayLookupService } from '../leave/holiday-lookup.service';
import { PrismaHolidayLookupService } from '../holiday/prisma-holiday-lookup.service';
import { BalanceService } from '../leave/balance.service';
import { AnalyticsService } from './analytics.service';
import { EmployeeDashboardService } from './employee-dashboard.service';
import { AnalyticsController } from './analytics.controller';
import { EmployeeDashboardController } from './employee-dashboard.controller';

@Module({
  imports: [
    PrismaModule,
    HolidayModule,
    AttendanceModule,
    NotificationModule,
  ],
  controllers: [AnalyticsController, EmployeeDashboardController],
  providers: [
    { provide: HolidayLookupService, useClass: PrismaHolidayLookupService },
    BalanceService,
    AnalyticsService,
    EmployeeDashboardService,
  ],
})
export class AnalyticsModule {}
