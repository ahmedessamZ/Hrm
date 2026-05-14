import { Module, UnprocessableEntityException } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { PrismaModule } from '../prisma/prisma.module';
import { EmployeeModule } from '../employee/employee.module';
import { FolderService } from './folder.service';
import { FolderController } from './folder.controller';
import { FolderSerializer } from './serializers/folder.serializer';
import { DocumentService } from './document.service';
import { DocumentController } from './document.controller';
import { DocumentEmployeeController } from './document-employee.controller';
import { DocumentSerializer } from './serializers/document.serializer';
import { DocumentEmployeeSerializer } from './serializers/document-employee.serializer';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  MAX_DOCUMENT_SIZE_BYTES,
} from './constants';

@Module({
  imports: [
    PrismaModule,
    EmployeeModule,
    // StorageModule is @Global — no explicit import needed
    MulterModule.register({
      storage: memoryStorage(),
      limits: { fileSize: MAX_DOCUMENT_SIZE_BYTES },
      fileFilter: (_req, file, cb) => {
        if (ALLOWED_DOCUMENT_MIME_TYPES.has(file.mimetype)) {
          cb(null, true);
        } else {
          cb(
            new UnprocessableEntityException({
              messageKey: 'validation.failed',
              errors: {
                file: [
                  `Disallowed MIME type: ${file.mimetype}. Allowed: pdf, doc, docx, xls, xlsx, ppt, pptx, jpg, jpeg, png, zip`,
                ],
              },
            }),
            false,
          );
        }
      },
    }),
  ],
  controllers: [
    FolderController,
    DocumentController,
    DocumentEmployeeController,
  ],
  providers: [
    FolderService,
    FolderSerializer,
    DocumentService,
    DocumentSerializer,
    DocumentEmployeeSerializer,
  ],
  exports: [FolderService, DocumentService],
})
export class DocumentModule {}
