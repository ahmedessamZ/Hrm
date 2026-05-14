import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { HolidayService } from './holiday.service';
import {
  CreateHolidaySchema,
  UpdateHolidaySchema,
  AdminHolidayQuerySchema,
} from '@hrm/dto';
import type {
  CreateHolidayDto,
  UpdateHolidayDto,
  AdminHolidayQueryDto,
} from '@hrm/dto';

@Controller('admin/holidays')
@UseGuards(AdminGuard, PermissionsGuard)
export class HolidayController {
  constructor(private readonly holidayService: HolidayService) {}

  @Get()
  @Permissions(PERMISSIONS.HOLIDAYS_VIEW)
  async list(
    @Query(new ZodValidationPipe(AdminHolidayQuerySchema)) query: AdminHolidayQueryDto,
  ) {
    const { data, meta } = await this.holidayService.list(query);
    return { messageKey: 'holiday.list_retrieved', data, meta };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.HOLIDAYS_CREATE)
  async create(
    @Body(new ZodValidationPipe(CreateHolidaySchema)) dto: CreateHolidayDto,
  ) {
    const { data, warning } = await this.holidayService.create(dto);
    return {
      messageKey: 'holiday.created',
      data,
      ...(warning ? { warning } : {}),
    };
  }

  @Get(':id')
  @Permissions(PERMISSIONS.HOLIDAYS_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.holidayService.findById(id);
    return { messageKey: 'holiday.retrieved', data };
  }

  @Put(':id')
  @Permissions(PERMISSIONS.HOLIDAYS_UPDATE)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateHolidaySchema)) dto: UpdateHolidayDto,
  ) {
    const data = await this.holidayService.update(id, dto);
    return { messageKey: 'holiday.updated', data };
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.HOLIDAYS_DELETE)
  async delete(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.holidayService.delete(id);
    return { messageKey: 'holiday.deleted', data };
  }
}
