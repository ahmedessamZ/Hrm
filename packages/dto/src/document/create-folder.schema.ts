import { z } from 'zod';

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export const CreateFolderSchema = z.object({
  name: z.string().min(1).max(255),
  parent_id: z.string().uuid().optional().nullable(),
  description: z.string().max(2000).optional().nullable(),
  color: z
    .string()
    .regex(HEX_COLOR_REGEX, 'Must be a hex color like #1976D2')
    .optional()
    .default('#1976D2'),
  is_private: z.coerce.boolean().optional().default(false),
});

export type CreateFolderDto = z.infer<typeof CreateFolderSchema>;
