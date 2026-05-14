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
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PERMISSIONS } from '../rbac/constants/permissions';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { DocumentService } from './document.service';
import {
  CreateDocumentSchema,
  UpdateDocumentSchema,
  DocumentQuerySchema,
} from '@hrm/dto';
import type {
  CreateDocumentDto,
  UpdateDocumentDto,
  DocumentQueryDto,
} from '@hrm/dto';

@Controller('admin/documents')
@UseGuards(AdminGuard, PermissionsGuard)
export class DocumentController {
  constructor(private readonly documents: DocumentService) {}

  @Get()
  @Permissions(PERMISSIONS.DOCUMENTS_VIEW)
  async list(
    @Query(new ZodValidationPipe(DocumentQuerySchema)) query: DocumentQueryDto,
  ) {
    const { data, meta } = await this.documents.list(query);
    return { messageKey: 'document.list_retrieved', data, meta };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.DOCUMENTS_CREATE)
  @UseInterceptors(FileInterceptor('file'))
  async create(
    @Body(new ZodValidationPipe(CreateDocumentSchema)) dto: CreateDocumentDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.documents.create(dto, file, user.id);
    return { message: 'Document created successfully', data };
  }

  @Get(':id')
  @Permissions(PERMISSIONS.DOCUMENTS_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.documents.findById(id);
    return { messageKey: 'document.retrieved', data };
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.DOCUMENTS_UPDATE)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Body(new ZodValidationPipe(UpdateDocumentSchema)) dto: UpdateDocumentDto,
  ) {
    // Spec §Validation Rules: file cannot be replaced via update.
    // PATCH is JSON-only; multipart bodies are rejected by the service.
    const data = await this.documents.update(id, dto, req.headers['content-type']);
    return { messageKey: 'document.updated', data };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(PERMISSIONS.DOCUMENTS_DELETE)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.documents.softDelete(id);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.DOCUMENTS_UPDATE)
  async restore(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.documents.restore(id);
    return { messageKey: 'document.restored', data };
  }

  @Get(':id/download')
  @Permissions(PERMISSIONS.DOCUMENTS_VIEW)
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: false }) res: Response,
  ) {
    const { file, buffer } = await this.documents.downloadForAdmin(id);
    const encoded = encodeURIComponent(file.originalName);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encoded}`,
    );
    res.setHeader('Content-Length', String(buffer.length));
    res.end(buffer);
  }
}
