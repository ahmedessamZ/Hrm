import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../rbac/constants/permissions';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CreateJobStageSchema, CreateJobStageDto } from '@hrm/dto';
import { UpdateJobStageSchema, UpdateJobStageDto } from '@hrm/dto';
import { JobStageService } from '../services/job-stage.service';
import { serializeJobStage } from '../serializers/job-stage.serializer';

@Controller('admin/recruitment/stages')
@UseGuards(AdminGuard, PermissionsGuard)
export class JobStageController {
  constructor(private readonly jobStageService: JobStageService) {}

  @Get()
  @Permissions(PERMISSIONS.RECRUITMENT_VIEW)
  async findAll() {
    const stages = await this.jobStageService.findAll();
    return stages.map(serializeJobStage);
  }

  @Post()
  @Permissions(PERMISSIONS.RECRUITMENT_MANAGE_PIPELINE)
  async create(@Body(new ZodValidationPipe(CreateJobStageSchema)) dto: CreateJobStageDto) {
    const stage = await this.jobStageService.create(dto);
    return serializeJobStage(stage);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const stage = await this.jobStageService.findById(id);
    return serializeJobStage(stage);
  }

  @Put(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_MANAGE_PIPELINE)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateJobStageSchema)) dto: UpdateJobStageDto,
  ) {
    const stage = await this.jobStageService.update(id, dto);
    return serializeJobStage(stage);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_MANAGE_PIPELINE)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.jobStageService.delete(id);
    return { messageKey: 'recruitment.stage_deleted' };
  }
}
