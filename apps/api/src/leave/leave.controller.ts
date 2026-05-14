import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { VacationTypeService } from './vacation-type.service';
import { AttendanceTypeService } from './attendance-type.service';
import { RequestService } from './request.service';
import { ApprovalService } from './approval.service';
import {
  CreateVacationTypeSchema,
  UpdateVacationTypeSchema,
  CreateAttendanceTypeSchema,
  UpdateAttendanceTypeSchema,
  ApproveRequestSchema,
  RejectRequestSchema,
  EscalateRequestSchema,
  CancelRequestSchema,
  RequestQuerySchema,
} from '@hrm/dto';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

@UseGuards(AdminGuard, PermissionsGuard)
@Controller('admin')
export class LeaveController {
  constructor(
    private readonly vacationTypeService: VacationTypeService,
    private readonly attendanceTypeService: AttendanceTypeService,
    private readonly requestService: RequestService,
    private readonly approvalService: ApprovalService,
  ) {}

  // ── Requests ─────────────────────────────────────────────────────────────

  @Permissions(PERMISSIONS.LEAVE_VIEW)
  @Get('requests')
  async listRequests(
    @Query(new ZodValidationPipe(RequestQuerySchema)) query: any,
  ) {
    return this.requestService.listAdmin(query);
  }

  @Permissions(PERMISSIONS.LEAVE_VIEW)
  @Get('requests/:id')
  async getRequest(@Param('id', ParseUUIDPipe) id: string) {
    return this.requestService.getById(id, 'admin');
  }

  @Permissions(PERMISSIONS.LEAVE_APPROVE)
  @Put('requests/:id/approve')
  async approveRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ApproveRequestSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    const updated = await this.approvalService.hrApprove(id, user.id, body.notes);
    return this.requestService.getById(updated.id, 'admin');
  }

  @Permissions(PERMISSIONS.LEAVE_REJECT)
  @Put('requests/:id/reject')
  async rejectRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(RejectRequestSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    const updated = await this.approvalService.hrReject(id, user.id, body.rejection_reason);
    return this.requestService.getById(updated.id, 'admin');
  }

  @Permissions(PERMISSIONS.LEAVE_APPROVE)
  @Put('requests/:id/escalate')
  async escalateRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(EscalateRequestSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    const updated = await this.approvalService.hrEscalate(id, user.id, body.escalated_to);
    return this.requestService.getById(updated.id, 'admin');
  }

  @Permissions(PERMISSIONS.LEAVE_APPROVE)
  @Put('requests/:id/cancel')
  async cancelRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.requestService.adminCancel(id, user.id, body.notes);
  }

  // ── Vacation Types ────────────────────────────────────────────────────────

  @Permissions(PERMISSIONS.LEAVE_VIEW)
  @Get('vacation-types')
  async listVacationTypes(@Query() query: any) {
    return this.vacationTypeService.list(query);
  }

  @Permissions(PERMISSIONS.LEAVE_MANAGE_TYPES)
  @Post('vacation-types')
  async createVacationType(
    @Body(new ZodValidationPipe(CreateVacationTypeSchema)) body: any,
  ) {
    return this.vacationTypeService.create(body);
  }

  @Permissions(PERMISSIONS.LEAVE_VIEW)
  @Get('vacation-types/:id')
  async getVacationType(@Param('id', ParseUUIDPipe) id: string) {
    return this.vacationTypeService.findById(id);
  }

  @Permissions(PERMISSIONS.LEAVE_MANAGE_TYPES)
  @Put('vacation-types/:id')
  async updateVacationType(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateVacationTypeSchema)) body: any,
  ) {
    return this.vacationTypeService.update(id, body);
  }

  @Permissions(PERMISSIONS.LEAVE_MANAGE_TYPES)
  @Delete('vacation-types/:id')
  async deleteVacationType(@Param('id', ParseUUIDPipe) id: string) {
    await this.vacationTypeService.delete(id);
    return { messageKey: 'leave.vacation_type_deleted' };
  }

  // ── Attendance Types ──────────────────────────────────────────────────────

  @Permissions(PERMISSIONS.LEAVE_VIEW)
  @Get('attendance-types')
  async listAttendanceTypes(@Query() query: any) {
    return this.attendanceTypeService.list(query);
  }

  @Permissions(PERMISSIONS.LEAVE_MANAGE_TYPES)
  @Post('attendance-types')
  async createAttendanceType(
    @Body(new ZodValidationPipe(CreateAttendanceTypeSchema)) body: any,
  ) {
    return this.attendanceTypeService.create(body);
  }

  @Permissions(PERMISSIONS.LEAVE_VIEW)
  @Get('attendance-types/:id')
  async getAttendanceType(@Param('id', ParseUUIDPipe) id: string) {
    return this.attendanceTypeService.findById(id);
  }

  @Permissions(PERMISSIONS.LEAVE_MANAGE_TYPES)
  @Put('attendance-types/:id')
  async updateAttendanceType(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateAttendanceTypeSchema)) body: any,
  ) {
    return this.attendanceTypeService.update(id, body);
  }

  @Permissions(PERMISSIONS.LEAVE_MANAGE_TYPES)
  @Delete('attendance-types/:id')
  async deleteAttendanceType(@Param('id', ParseUUIDPipe) id: string) {
    await this.attendanceTypeService.delete(id);
    return { messageKey: 'leave.attendance_type_deleted' };
  }
}
