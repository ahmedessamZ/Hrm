import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { EmployeeGuard } from '../common/guards/employee.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RequestService } from './request.service';
import { VacationTypeService } from './vacation-type.service';
import { AttendanceTypeService } from './attendance-type.service';
import {
  CreateLeaveRequestSchema,
  CancelRequestSchema,
  RequestQuerySchema,
  BalanceQuerySchema,
} from '@hrm/dto';
import type { CreateLeaveRequestDto } from '@hrm/dto';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

@UseGuards(EmployeeGuard)
@Controller('employee')
export class LeaveEmployeeController {
  constructor(
    private readonly requestService: RequestService,
    private readonly vacationTypeService: VacationTypeService,
    private readonly attendanceTypeService: AttendanceTypeService,
  ) {}

  @Get('requests')
  async listRequests(
    @Query(new ZodValidationPipe(RequestQuerySchema)) query: any,
    @CurrentUser() user: AuthUser,
  ) {
    const result = await this.requestService.listOwn(user.id, query);
    return { messageKey: 'leave.requests_retrieved', data: result.data, meta: result.meta };
  }

  @Post('requests')
  @UseInterceptors(
    FilesInterceptor('attachments', 5, { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  async submitRequest(
    @Body(new ZodValidationPipe(CreateLeaveRequestSchema)) dto: CreateLeaveRequestDto,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    const data = dto.type === 'vacation'
      ? await this.requestService.submitVacation(user.id, dto, files)
      : await this.requestService.submitAttendance(user.id, dto, files);
    return { messageKey: 'leave.request_submitted', data };
  }

  @Get('requests/:id')
  async getRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.requestService.getById(id, { employeeId: user.id });
  }

  @Put('requests/:id/cancel')
  async cancelRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) _body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.requestService.cancelOwn(id, user.id);
  }

  @Get('balance')
  async getBalance(
    @Query(new ZodValidationPipe(BalanceQuerySchema)) query: any,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.requestService.getBalanceForCurrentYear(user.id, query.year);
    return { messageKey: 'leave.balance_retrieved', data };
  }

  @Get('vacation-types')
  async listVacationTypes() {
    const data = await this.vacationTypeService.listActiveForEmployee();
    return { messageKey: 'leave.vacation_types_retrieved', data };
  }

  @Get('attendance-types')
  async listAttendanceTypes(@CurrentUser() user: AuthUser) {
    const data = await this.attendanceTypeService.listActiveWithUsage(user.id);
    return { messageKey: 'leave.attendance_types_retrieved', data };
  }
}
