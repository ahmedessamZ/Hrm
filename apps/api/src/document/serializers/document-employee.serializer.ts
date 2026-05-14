import { Injectable } from '@nestjs/common';
import type { Document, File, Folder } from '@prisma/client';
import type { DocumentEmployeeResource } from '@hrm/types';

type DocumentForEmployee = Document & {
  folder: Folder | null;
  file: File;
};

@Injectable()
export class DocumentEmployeeSerializer {
  serialize(doc: DocumentForEmployee): DocumentEmployeeResource {
    return {
      id: doc.id,
      title: doc.title,
      description: doc.description,
      folder: doc.folder
        ? { id: doc.folder.id, name: doc.folder.name }
        : null,
      file: {
        original_name: doc.file.originalName,
        mime_type: doc.file.mimeType,
        size: doc.file.size,
      },
      created_at: doc.createdAt.toISOString(),
    };
  }
}
