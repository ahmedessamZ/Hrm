import { Injectable } from '@nestjs/common';
import type {
  Admin,
  Document,
  Employee,
  File,
  Folder,
} from '@prisma/client';
import type { DocumentResource } from '@hrm/types';

type DocumentWithRelations = Document & {
  folder: Folder | null;
  file: File;
  assignee: Employee | null;
  creator: Admin;
};

@Injectable()
export class DocumentSerializer {
  serialize(doc: DocumentWithRelations): DocumentResource {
    return {
      id: doc.id,
      title: doc.title,
      description: doc.description,
      folder: doc.folder
        ? { id: doc.folder.id, name: doc.folder.name }
        : null,
      file: {
        id: doc.file.id,
        original_name: doc.file.originalName,
        mime_type: doc.file.mimeType,
        size: doc.file.size,
      },
      assigned_to: doc.assignee
        ? {
            id: doc.assignee.id,
            name: doc.assignee.name,
            employee_id: doc.assignee.employeeId,
          }
        : null,
      is_private: doc.isPrivate,
      created_by: { id: doc.creator.id, name: doc.creator.name },
      metadata: doc.metadata as Record<string, unknown> | null,
      last_accessed_at: doc.lastAccessedAt
        ? doc.lastAccessedAt.toISOString()
        : null,
      deleted_at: doc.deletedAt ? doc.deletedAt.toISOString() : null,
      created_at: doc.createdAt.toISOString(),
      updated_at: doc.updatedAt.toISOString(),
    };
  }

  serializeMany(docs: DocumentWithRelations[]): DocumentResource[] {
    return docs.map((d) => this.serialize(d));
  }
}
