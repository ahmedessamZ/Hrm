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
import {
  CreateWorkPlanSchema,
  UpdateWorkPlanSchema,
  WorkPlanQuerySchema,
  AssignWorkPlanSchema,
} from '@hrm/dto';
import type {
  CreateWorkPlanDto,
  UpdateWorkPlanDto,
  WorkPlanQueryDto,
  AssignWorkPlanDto,
} from '@hrm/dto';
import { WorkPlanService } from './work-plan.service';

@Controller('admin/work-plans')
@UseGuards(AdminGuard, PermissionsGuard)
export class WorkPlanController {
  constructor(private readonly service: WorkPlanService) {}

  @Get()
  @Permissions(PERMISSIONS.WORK_PLANS_VIEW)
  async list(@Query(new ZodValidationPipe(WorkPlanQuerySchema)) query: WorkPlanQueryDto) {
    const { data, meta } = await this.service.list(query);
    return { messageKey: 'work_plan.list_retrieved', data, meta };
  }

  @Post()
  @Permissions(PERMISSIONS.WORK_PLANS_CREATE)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body(new ZodValidationPipe(CreateWorkPlanSchema)) dto: CreateWorkPlanDto) {
    const data = await this.service.create(dto);
    return { messageKey: 'work_plan.created', data };
  }

  @Get(':id')
  @Permissions(PERMISSIONS.WORK_PLANS_VIEW)
  async get(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.service.get(id);
    return { messageKey: 'work_plan.retrieved', data };
  }

  @Put(':id')
  @Permissions(PERMISSIONS.WORK_PLANS_UPDATE)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateWorkPlanSchema)) dto: UpdateWorkPlanDto,
  ) {
    const data = await this.service.update(id, dto);
    return { messageKey: 'work_plan.updated', data };
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.WORK_PLANS_DELETE)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.service.remove(id);
    return { messageKey: 'work_plan.deleted', data };
  }

  @Post(':id/assign')
  @Permissions(PERMISSIONS.WORK_PLANS_ASSIGN)
  @HttpCode(HttpStatus.OK)
  async assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(AssignWorkPlanSchema)) dto: AssignWorkPlanDto,
  ) {
    const data = await this.service.assignEmployees(id, dto);
    return { message: 'Employees assigned', data };
  }
}
