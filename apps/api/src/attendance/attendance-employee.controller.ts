import {
  Controller,
  Get,
  Post,
  HttpCode,
  HttpStatus,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { EmployeeGuard } from '../common/guards/employee.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  EmployeeAttendanceQuerySchema,
  EmployeeStatsQuerySchema,
} from '@hrm/dto';
import type {
  EmployeeAttendanceQueryDto,
  EmployeeStatsQueryDto,
} from '@hrm/dto';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { AttendanceService } from './attendance.service';
import { TimeService } from '../common/time/time.service';
import { toAttendanceTodayResponse } from './serializers/attendance-today.serializer';
import { toAttendanceDurationResponse } from './serializers/attendance-duration.serializer';

@Controller('employee/attendance')
@UseGuards(EmployeeGuard)
export class AttendanceEmployeeController {
  constructor(
    private readonly service: AttendanceService,
    private readonly time: TimeService,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(EmployeeAttendanceQuerySchema))
    query: EmployeeAttendanceQueryDto,
  ) {
    const { data, meta } = await this.service.listForEmployee(user.id, {
      month: query.month,
      page: query.page,
      per_page: query.per_page,
    });
    return { messageKey: 'attendance.list_retrieved', data, meta };
  }

  @Get('today')
  async today(@CurrentUser() user: AuthUser) {
    const row = await this.service.getTodayRow(user.id);
    return {
      messageKey: 'attendance.today_retrieved',
      data: toAttendanceTodayResponse(row, this.time),
    };
  }

  @Get('duration')
  @Throttle({ global: { limit: 120, ttl: 60_000 } })
  async duration(@CurrentUser() user: AuthUser) {
    const row = await this.service.getOpenTodayRow(user.id);
    return {
      messageKey: 'attendance.duration_retrieved',
      data: toAttendanceDurationResponse(row, this.time),
    };
  }

  @Post('check-in')
  @HttpCode(HttpStatus.CREATED)
  async checkIn(@CurrentUser() user: AuthUser) {
    const data = await this.service.checkIn(user.id);
    return { messageKey: 'attendance.checked_in', data };
  }

  @Post('check-out')
  @HttpCode(HttpStatus.OK)
  async checkOut(@CurrentUser() user: AuthUser) {
    const data = await this.service.checkOut(user.id);
    return { messageKey: 'attendance.checked_out', data };
  }

  @Get('stats')
  async stats(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(EmployeeStatsQuerySchema)) query: EmployeeStatsQueryDto,
  ) {
    const data = await this.service.monthlyStatsForEmployee(user.id, query.month);
    return { messageKey: 'attendance.monthly_stats_retrieved', data };
  }
}
