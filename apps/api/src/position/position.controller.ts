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
  CreatePositionSchema,
  UpdatePositionSchema,
  PositionQuerySchema,
} from '@hrm/dto';
import type {
  CreatePositionDto,
  UpdatePositionDto,
  PositionQueryDto,
} from '@hrm/dto';
import { PositionService } from './position.service';

@Controller('admin/positions')
@UseGuards(AdminGuard, PermissionsGuard)
export class PositionController {
  constructor(private readonly positionService: PositionService) {}

  @Get()
  @Permissions(PERMISSIONS.POSITIONS_VIEW)
  @Header('Cache-Control', 'private, max-age=30')
  findAll(@Query(new ZodValidationPipe(PositionQuerySchema)) query: PositionQueryDto) {
    return this.positionService.findAll(query);
  }

  @Post()
  @Permissions(PERMISSIONS.POSITIONS_CREATE)
  create(@Body(new ZodValidationPipe(CreatePositionSchema)) dto: CreatePositionDto) {
    return this.positionService.create(dto);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.POSITIONS_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.positionService.findOne(id);
  }

  @Put(':id')
  @Permissions(PERMISSIONS.POSITIONS_UPDATE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdatePositionSchema)) dto: UpdatePositionDto,
  ) {
    return this.positionService.update(id, dto);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.POSITIONS_DELETE)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.positionService.remove(id);
  }
}
