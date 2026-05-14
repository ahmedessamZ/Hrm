import { z } from 'zod';

export const ALLOWED_FILE_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'jpg',
  'jpeg',
  'png',
  'zip',
] as const;

export const DocumentQuerySchema = z
  .object({
    search: z.string().optional(),
    folder_id: z.string().uuid().optional(),
    assigned_to: z.string().uuid().optional(),
    file_type: z.enum(ALLOWED_FILE_EXTENSIONS).optional(),
    include_deleted: z.coerce.boolean().optional().default(false),
    /**
     * M024 follow-up to Q3: when `true`, returns ONLY soft-deleted documents
     * (the Trash pseudo-folder uses this). Mutually exclusive with
     * `include_deleted`; passing both yields a 422 via the refine below.
     */
    deleted_only: z.coerce.boolean().optional().default(false),
    sort_by: z
      .enum(['title', 'created_at', 'updated_at'])
      .default('created_at'),
    sort_order: z.enum(['asc', 'desc']).default('desc'),
    page: z.coerce.number().int().min(1).default(1),
    per_page: z.coerce.number().int().min(1).max(100).default(15),
  })
  .refine((q) => !(q.deleted_only && q.include_deleted), {
    message: 'i18n:validation.deleted_only_include_deleted_mutex',
    path: ['deleted_only'],
  });

export type DocumentQueryDto = z.infer<typeof DocumentQuerySchema>;
