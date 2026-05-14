import { z } from 'zod';

// Intentionally omits `file` — the uploaded file cannot be replaced via update.
// The controller additionally rejects requests that include a `file` multipart
// part with 422.

export const UpdateDocumentSchema = z
  .object({
    title: z.string().min(1).max(255).optional(),
    description: z.string().max(2000).nullable().optional(),
    folder_id: z.string().uuid().nullable().optional(),
    assigned_to: z.string().uuid().nullable().optional(),
    is_private: z.coerce.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one field must be provided',
  });

export type UpdateDocumentDto = z.infer<typeof UpdateDocumentSchema>;
