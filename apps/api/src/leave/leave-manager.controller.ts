import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { EmployeeGuard } from '../common/guards/employee.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RequestService } from './request.service';
import { ApprovalService } from './approval.service';
import {
  ApproveRequestSchema,
  RejectRequestSchema,
  ManagerToReviewQuerySchema,
  TeamRequestQuerySchema,
} from '@hrm/dto';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

@UseGuards(EmployeeGuard)
@Controller('employee')
export class LeaveManagerController {
  constructor(
    private readonly requestService: RequestService,
    private readonly approvalService: ApprovalService,
  ) {}

  @Get('requests/to-review')
  async listToReview(
    @Query(new ZodValidationPipe(ManagerToReviewQuerySchema)) query: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.requestService.listToReview(user.id, query);
  }

  @Get('team-requests')
  async listTeamRequests(
    @Query(new ZodValidationPipe(TeamRequestQuerySchema)) query: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.requestService.listTeamRequests(user.id, query);
  }

  @Get('requests/:id/detail-as-manager')
  async getDetailAsManager(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.requestService.getByIdAsManager(id, user.id);
  }

  @Put('requests/:id/approve')
  async approveRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ApproveRequestSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    const updated = await this.approvalService.managerApprove(id, user.id, body.notes);
    return this.requestService.getById(updated.id, { employeeId: user.id });
  }

  @Put('requests/:id/reject')
  async rejectRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(RejectRequestSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    const updated = await this.approvalService.managerReject(id, user.id, body.rejection_reason);
    return this.requestService.getById(updated.id, { employeeId: user.id });
  }
}
