import { z } from 'zod';

export const FolderQuerySchema = z.object({
  parent_id: z.string().uuid().optional(),
  /**
   * M024 follow-up to Q4: when `true`, returns folders across the entire
   * hierarchy regardless of `parent_id`. The frontend's eager folder-tree
   * fetch (`useFolderTree`) builds the tree client-side from the flat list.
   * Default `false` preserves existing behavior (only roots / direct children).
   */
  include_descendants: z.coerce.boolean().optional().default(false),
});

export type FolderQueryDto = z.infer<typeof FolderQuerySchema>;
