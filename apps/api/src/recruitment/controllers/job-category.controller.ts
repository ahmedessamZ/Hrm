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
import { CreateJobCategorySchema, CreateJobCategoryDto } from '@hrm/dto';
import { UpdateJobCategorySchema, UpdateJobCategoryDto } from '@hrm/dto';
import { JobCategoryService } from '../services/job-category.service';
import { serializeJobCategory } from '../serializers/job-category.serializer';

@Controller('admin/recruitment/categories')
@UseGuards(AdminGuard, PermissionsGuard)
export class JobCategoryController {
  constructor(private readonly jobCategoryService: JobCategoryService) {}

  @Get()
  @Permissions(PERMISSIONS.RECRUITMENT_VIEW)
  async findAll() {
    const categories = await this.jobCategoryService.findAll();
    return categories.map(serializeJobCategory);
  }

  @Post()
  @Permissions(PERMISSIONS.RECRUITMENT_CREATE)
  async create(@Body(new ZodValidationPipe(CreateJobCategorySchema)) dto: CreateJobCategoryDto) {
    const category = await this.jobCategoryService.create(dto);
    return serializeJobCategory(category);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const category = await this.jobCategoryService.findById(id);
    return serializeJobCategory(category);
  }

  @Put(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_UPDATE)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateJobCategorySchema)) dto: UpdateJobCategoryDto,
  ) {
    const category = await this.jobCategoryService.update(id, dto);
    return serializeJobCategory(category);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_DELETE)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.jobCategoryService.delete(id);
    return { messageKey: 'recruitment.category_deleted' };
  }
}
