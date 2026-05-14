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
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../rbac/constants/permissions';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CreateJobOpeningSchema, CreateJobOpeningDto } from '@hrm/dto';
import { UpdateJobOpeningSchema, UpdateJobOpeningDto } from '@hrm/dto';
import { JobOpeningQuerySchema, JobOpeningQueryDto } from '@hrm/dto';
import { JobOpeningService } from '../services/job-opening.service';
import { JobApplicationService } from '../services/job-application.service';
import { serializeJobOpening } from '../serializers/job-opening.serializer';
import { serializeJobOpeningList } from '../serializers/job-opening-list.serializer';
import { ApplicationQuerySchema, ApplicationQueryDto } from '@hrm/dto';

@Controller('admin/recruitment/jobs')
@UseGuards(AdminGuard, PermissionsGuard)
export class JobOpeningController {
  constructor(
    private readonly jobOpeningService: JobOpeningService,
    private readonly jobApplicationService: JobApplicationService,
  ) {}

  @Get()
  @Permissions(PERMISSIONS.RECRUITMENT_VIEW)
  async list(
    @Query(new ZodValidationPipe(JobOpeningQuerySchema)) query: JobOpeningQueryDto,
  ) {
    const result = await this.jobOpeningService.list(query);
    return {
      messageKey: 'recruitment.openings_retrieved',
      data: result.data.map(serializeJobOpeningList),
      meta: result.meta,
    };
  }

  @Post()
  @Permissions(PERMISSIONS.RECRUITMENT_CREATE)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body(new ZodValidationPipe(CreateJobOpeningSchema)) dto: CreateJobOpeningDto,
    @CurrentUser() user: { id: string },
  ) {
    const job = await this.jobOpeningService.create(dto, user.id);
    return serializeJobOpening(job);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const job = await this.jobOpeningService.findById(id);
    return serializeJobOpening(job);
  }

  @Put(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_UPDATE)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateJobOpeningSchema)) dto: UpdateJobOpeningDto,
  ) {
    const job = await this.jobOpeningService.update(id, dto);
    return serializeJobOpening(job);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_DELETE)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.jobOpeningService.softDelete(id);
    return { messageKey: 'recruitment.opening_deleted' };
  }

  @Get(':id/applications')
  @Permissions(PERMISSIONS.RECRUITMENT_VIEW)
  async listApplications(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(ApplicationQuerySchema)) query: ApplicationQueryDto,
  ) {
    return this.jobApplicationService.listByJob(id, query);
  }
}
