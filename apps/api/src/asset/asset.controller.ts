import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  CreateAssetSchema,
  UpdateAssetSchema,
  QueryAssetSchema,
  AssignAssetSchema,
} from '@hrm/dto';
import type {
  CreateAssetDto,
  UpdateAssetDto,
  QueryAssetDto,
  AssignAssetDto,
} from '@hrm/dto';
import { AssetService } from './asset.service';

@Controller('admin/assets')
@UseGuards(AdminGuard, PermissionsGuard)
export class AssetController {
  constructor(private readonly assetService: AssetService) {}

  @Get()
  @Permissions(PERMISSIONS.ASSETS_VIEW)
  list(@Query(new ZodValidationPipe(QueryAssetSchema)) query: QueryAssetDto) {
    return this.assetService.list(query);
  }

  @Post()
  @Permissions(PERMISSIONS.ASSETS_CREATE)
  create(@Body(new ZodValidationPipe(CreateAssetSchema)) dto: CreateAssetDto) {
    return this.assetService.create(dto);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.ASSETS_VIEW)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.assetService.findById(id);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.ASSETS_UPDATE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateAssetSchema)) dto: UpdateAssetDto,
  ) {
    return this.assetService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(PERMISSIONS.ASSETS_DELETE)
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.assetService.softDelete(id);
  }

  @Post(':id/assign')
  @Permissions(PERMISSIONS.ASSETS_ASSIGN)
  assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(AssignAssetSchema)) dto: AssignAssetDto,
  ) {
    return this.assetService.assign(id, dto);
  }

  @Post(':id/return')
  @Permissions(PERMISSIONS.ASSETS_ASSIGN)
  return_(@Param('id', ParseUUIDPipe) id: string) {
    return this.assetService.returnAsset(id);
  }
}
