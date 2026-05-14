import { z } from 'zod';

// NOTE: the `file` multipart part is validated by multer (size + MIME whitelist)
// and re-validated in the service. It is NOT part of this Zod schema, which
// validates metadata body fields only.

export const CreateDocumentSchema = z.object({
  title: z.string().min(1).max(255),
  description: z.string().max(2000).optional().nullable(),
  folder_id: z.string().uuid().optional().nullable(),
  assigned_to: z.string().uuid().optional().nullable(),
  is_private: z.coerce.boolean().optional().default(false),
});

export type CreateDocumentDto = z.infer<typeof CreateDocumentSchema>;
