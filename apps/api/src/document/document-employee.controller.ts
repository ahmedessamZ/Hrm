import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { EmployeeGuard } from '../common/guards/employee.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { DocumentService } from './document.service';
import { DocumentQuerySchema } from '@hrm/dto';
import type { DocumentQueryDto } from '@hrm/dto';

@Controller('employee/documents')
@UseGuards(EmployeeGuard)
export class DocumentEmployeeController {
  constructor(private readonly documents: DocumentService) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(DocumentQuerySchema)) query: DocumentQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    const { data, meta } = await this.documents.listForEmployee(user.id, query);
    return { messageKey: 'document.list_retrieved', data, meta };
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.documents.findByIdForEmployee(user.id, id);
    return { messageKey: 'document.retrieved', data };
  }

  @Get(':id/download')
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: false }) res: Response,
  ) {
    const { file, buffer } = await this.documents.downloadForEmployee(
      user.id,
      id,
    );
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
