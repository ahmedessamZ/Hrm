import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { RbacModule } from '../rbac/rbac.module';
import { CommonModule } from '../common/common.module';
import { HolidayController } from './holiday.controller';
import { HolidayEmployeeController } from './holiday-employee.controller';
import { HolidayService } from './holiday.service';
import { HolidaySerializer } from './serializers/holiday.serializer';
import { HolidayEmployeeSerializer } from './serializers/holiday-employee.serializer';

@Module({
  imports: [PrismaModule, RbacModule, CommonModule],
  controllers: [HolidayController, HolidayEmployeeController],
  providers: [HolidayService, HolidaySerializer, HolidayEmployeeSerializer],
  exports: [HolidayService],
})
export class HolidayModule {}
