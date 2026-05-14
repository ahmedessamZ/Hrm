import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { RbacModule } from '../rbac/rbac.module';
import { AttendanceModule } from '../attendance/attendance.module';
import { HolidayModule } from '../holiday/holiday.module';
import { PrismaHolidayLookupService } from '../holiday/prisma-holiday-lookup.service';
import { HolidayLookupService } from './holiday-lookup.service';
import { VacationTypeService } from './vacation-type.service';
import { VacationTypeSerializer } from './serializers/vacation-type.serializer';
import { AttendanceTypeSerializer } from './serializers/attendance-type.serializer';
import { RequestSerializer } from './serializers/request.serializer';
import { RequestListSerializer } from './serializers/request-list.serializer';
import { RequestApprovalSerializer } from './serializers/request-approval.serializer';
import { BalanceSerializer } from './serializers/balance.serializer';
import { AttendanceTypeService } from './attendance-type.service';
import { BalanceService } from './balance.service';
import { ApprovalService } from './approval.service';
import { RequestService } from './request.service';
import { LeaveController } from './leave.controller';
import { LeaveEmployeeController } from './leave-employee.controller';
import { LeaveManagerController } from './leave-manager.controller';

@Module({
  imports: [PrismaModule, StorageModule, RbacModule, AttendanceModule, HolidayModule],
  controllers: [LeaveController, LeaveEmployeeController, LeaveManagerController],
  providers: [
    // M07's HolidayLookupService is now backed by M08's concrete adapter
    // (was: NoOpHolidayLookupService). See specs/008-holidays/research.md § Decision 1.
    // PrismaHolidayLookupService's HolidayService dependency is satisfied by HolidayModule (imported above).
    { provide: HolidayLookupService, useClass: PrismaHolidayLookupService },
    VacationTypeSerializer,
    AttendanceTypeSerializer,
    RequestSerializer,
    RequestListSerializer,
    RequestApprovalSerializer,
    BalanceSerializer,
    VacationTypeService,
    AttendanceTypeService,
    BalanceService,
    ApprovalService,
    RequestService,
  ],
})
export class LeaveModule {}
