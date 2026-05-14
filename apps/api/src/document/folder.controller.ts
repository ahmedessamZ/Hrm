import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PERMISSIONS } from '../rbac/constants/permissions';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { FolderService } from './folder.service';
import {
  CreateFolderSchema,
  UpdateFolderSchema,
  FolderQuerySchema,
} from '@hrm/dto';
import type {
  CreateFolderDto,
  UpdateFolderDto,
  FolderQueryDto,
} from '@hrm/dto';

@Controller('admin/folders')
@UseGuards(AdminGuard, PermissionsGuard)
export class FolderController {
  constructor(private readonly folders: FolderService) {}

  @Get()
  @Permissions(PERMISSIONS.DOCUMENTS_VIEW)
  async list(
    @Query(new ZodValidationPipe(FolderQuerySchema)) query: FolderQueryDto,
  ) {
    const data = await this.folders.list(query);
    return { messageKey: 'document.folders_retrieved', data };
  }

  @Get(':id')
  @Permissions(PERMISSIONS.DOCUMENTS_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.folders.findById(id);
    return { messageKey: 'document.folder_retrieved', data };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.DOCUMENTS_CREATE)
  async create(
    @Body(new ZodValidationPipe(CreateFolderSchema)) dto: CreateFolderDto,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.folders.create(dto, user.id);
    return { messageKey: 'document.folder_created', data };
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.DOCUMENTS_UPDATE)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateFolderSchema)) dto: UpdateFolderDto,
  ) {
    const data = await this.folders.update(id, dto);
    return { messageKey: 'document.folder_updated', data };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(PERMISSIONS.DOCUMENTS_DELETE)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.folders.delete(id);
  }
}
