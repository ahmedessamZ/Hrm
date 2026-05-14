import { Injectable } from '@nestjs/common';
import type { Admin, Folder } from '@prisma/client';
import type {
  FolderChildSummary,
  FolderResource,
} from '@hrm/types';

type FolderWithCreator = Folder & { creator: Admin };

export interface FolderCounts {
  childrenCount: number;
  documentsCount: number;
}

@Injectable()
export class FolderSerializer {
  serialize(
    folder: FolderWithCreator,
    counts: FolderCounts,
    children?: (FolderWithCreator & { _counts?: FolderCounts })[],
  ): FolderResource {
    const base: FolderResource = {
      id: folder.id,
      name: folder.name,
      description: folder.description,
      color: folder.color,
      is_private: folder.isPrivate,
      parent_id: folder.parentId,
      created_by: { id: folder.creator.id, name: folder.creator.name },
      children_count: counts.childrenCount,
      documents_count: counts.documentsCount,
      created_at: folder.createdAt.toISOString(),
      updated_at: folder.updatedAt.toISOString(),
    };
    if (children) {
      base.children = children.map(
        (c): FolderChildSummary => ({
          id: c.id,
          name: c.name,
          parent_id: c.parentId,
          children_count: c._counts?.childrenCount ?? 0,
          documents_count: c._counts?.documentsCount ?? 0,
        }),
      );
    }
    return base;
  }

  serializeMany(
    rows: Array<{ folder: FolderWithCreator; counts: FolderCounts }>,
  ): FolderResource[] {
    return rows.map((r) => this.serialize(r.folder, r.counts));
  }
}
