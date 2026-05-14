import {
  Controller,
  Get,
  Post,
  Put,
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
import { CreateApplicationSchema, CreateApplicationDto } from '@hrm/dto';
import { ApplicationQuerySchema, ApplicationQueryDto } from '@hrm/dto';
import {
  MoveApplicationStageSchema,
  MoveApplicationStageDto,
} from '@hrm/dto';
import {
  UpdateApplicationStatusSchema,
  UpdateApplicationStatusDto,
} from '@hrm/dto';
import {
  CreateApplicationNoteSchema,
  CreateApplicationNoteDto,
} from '@hrm/dto';
import { JobApplicationService } from '../services/job-application.service';
import { serializeApplication } from '../serializers/job-application.serializer';
import { serializeNote } from '../serializers/application-note.serializer';

@Controller('admin/recruitment/applications')
@UseGuards(AdminGuard, PermissionsGuard)
export class JobApplicationController {
  constructor(private readonly jobApplicationService: JobApplicationService) {}

  @Get()
  @Permissions(PERMISSIONS.RECRUITMENT_VIEW)
  async list(
    @Query(new ZodValidationPipe(ApplicationQuerySchema)) query: ApplicationQueryDto,
  ) {
    return this.jobApplicationService.listAll(query);
  }

  @Post()
  @Permissions(PERMISSIONS.RECRUITMENT_MANAGE_PIPELINE)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body(new ZodValidationPipe(CreateApplicationSchema)) dto: CreateApplicationDto,
    @CurrentUser() user: { id: string },
  ) {
    const app = await this.jobApplicationService.create(dto, user.id);
    return serializeApplication(app);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const app = await this.jobApplicationService.findById(id);
    return serializeApplication(app);
  }

  @Put(':id/stage')
  @Permissions(PERMISSIONS.RECRUITMENT_MANAGE_PIPELINE)
  async moveStage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(MoveApplicationStageSchema)) dto: MoveApplicationStageDto,
  ) {
    const app = await this.jobApplicationService.moveStage(id, dto);
    return serializeApplication(app);
  }

  @Put(':id/status')
  @Permissions(PERMISSIONS.RECRUITMENT_MANAGE_PIPELINE)
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateApplicationStatusSchema)) dto: UpdateApplicationStatusDto,
  ) {
    const app = await this.jobApplicationService.updateStatus(id, dto);
    return serializeApplication(app);
  }

  @Post(':id/notes')
  @Permissions(PERMISSIONS.RECRUITMENT_MANAGE_PIPELINE)
  @HttpCode(HttpStatus.CREATED)
  async addNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(CreateApplicationNoteSchema)) dto: CreateApplicationNoteDto,
    @CurrentUser() user: { id: string },
  ) {
    const note = await this.jobApplicationService.addNote(id, dto, user.id);
    return serializeNote(note);
  }
}
