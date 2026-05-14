import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  CreateAttendanceSchema,
  UpdateAttendanceSchema,
  AttendanceQuerySchema,
} from '@hrm/dto';
import type {
  CreateAttendanceDto,
  UpdateAttendanceDto,
  AttendanceQueryDto,
} from '@hrm/dto';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { AttendanceService } from './attendance.service';

@Controller('admin/attendance')
@UseGuards(AdminGuard, PermissionsGuard)
export class AttendanceController {
  constructor(private readonly service: AttendanceService) {}

  @Get()
  @Permissions(PERMISSIONS.ATTENDANCE_VIEW)
  async list(
    @Query(new ZodValidationPipe(AttendanceQuerySchema)) query: AttendanceQueryDto,
  ) {
    const { data, meta } = await this.service.listForAdmin(query);
    return { messageKey: 'attendance.list_retrieved', data, meta };
  }

  @Get('stats')
  @Permissions(PERMISSIONS.ATTENDANCE_VIEW_REPORTS)
  async stats() {
    const data = await this.service.todayStats();
    return { messageKey: 'attendance.stats_retrieved', data };
  }

  @Post()
  @Permissions(PERMISSIONS.ATTENDANCE_CREATE)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(CreateAttendanceSchema)) dto: CreateAttendanceDto,
  ) {
    const data = await this.service.createManual(user.id, dto);
    return { messageKey: 'attendance.created', data };
  }

  @Put(':id')
  @Permissions(PERMISSIONS.ATTENDANCE_UPDATE)
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateAttendanceSchema)) dto: UpdateAttendanceDto,
  ) {
    const data = await this.service.updateRecord(user.id, id, dto);
    return { messageKey: 'attendance.updated', data };
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.ATTENDANCE_DELETE)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const data = await this.service.deleteRecord(user.id, id);
    return { messageKey: 'attendance.deleted', data };
  }
}
