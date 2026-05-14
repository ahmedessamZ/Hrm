import {
  Controller,
  Get,
  Header,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  CreateDepartmentSchema,
  UpdateDepartmentSchema,
  DepartmentQuerySchema,
  PositionQuerySchema,
} from '@hrm/dto';
import type {
  CreateDepartmentDto,
  UpdateDepartmentDto,
  DepartmentQueryDto,
  PositionQueryDto,
} from '@hrm/dto';
import { DepartmentService } from './department.service';
import { PositionService } from '../position/position.service';

@Controller('admin/departments')
@UseGuards(AdminGuard, PermissionsGuard)
export class DepartmentController {
  constructor(
    private readonly departmentService: DepartmentService,
    private readonly positionService: PositionService,
  ) {}

  @Get()
  @Permissions(PERMISSIONS.DEPARTMENTS_VIEW)
  @Header('Cache-Control', 'private, max-age=30')
  findAll(@Query(new ZodValidationPipe(DepartmentQuerySchema)) query: DepartmentQueryDto) {
    return this.departmentService.findAll(query);
  }

  @Post()
  @Permissions(PERMISSIONS.DEPARTMENTS_CREATE)
  create(@Body(new ZodValidationPipe(CreateDepartmentSchema)) dto: CreateDepartmentDto) {
    return this.departmentService.create(dto);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.DEPARTMENTS_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.departmentService.findOne(id);
  }

  @Put(':id')
  @Permissions(PERMISSIONS.DEPARTMENTS_UPDATE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateDepartmentSchema)) dto: UpdateDepartmentDto,
  ) {
    return this.departmentService.update(id, dto);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.DEPARTMENTS_DELETE)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.departmentService.remove(id);
  }

  @Get(':id/positions')
  @Permissions(PERMISSIONS.POSITIONS_VIEW)
  findPositionsInDepartment(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(PositionQuerySchema)) query: PositionQueryDto,
  ) {
    return this.positionService.findByDepartment(id, query);
  }
}
