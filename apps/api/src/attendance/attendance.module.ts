import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { RbacModule } from '../rbac/rbac.module';
import { StorageModule } from '../storage/storage.module';
import { TimeModule } from '../common/time/time.module';
import { AttendanceService } from './attendance.service';
import { AttendanceController } from './attendance.controller';
import { AttendanceEmployeeController } from './attendance-employee.controller';
import { WorkPlanResolverService } from './services/work-plan-resolver.service';
import { LateCalculatorService } from './services/late-calculator.service';
import { WorkingHoursCalculatorService } from './services/working-hours-calculator.service';
import { MonthlyStatsService } from './services/monthly-stats.service';

@Module({
  imports: [PrismaModule, RbacModule, StorageModule, TimeModule],
  controllers: [AttendanceController, AttendanceEmployeeController],
  providers: [
    AttendanceService,
    WorkPlanResolverService,
    LateCalculatorService,
    WorkingHoursCalculatorService,
    MonthlyStatsService,
  ],
  exports: [AttendanceService, WorkPlanResolverService],
})
export class AttendanceModule {}
