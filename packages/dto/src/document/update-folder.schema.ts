import { z } from 'zod';

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export const UpdateFolderSchema = z
  .object({
    name: z.string().min(1).max(255).optional(),
    parent_id: z.string().uuid().nullable().optional(),
    description: z.string().max(2000).nullable().optional(),
    color: z
      .string()
      .regex(HEX_COLOR_REGEX, 'Must be a hex color like #1976D2')
      .optional(),
    is_private: z.coerce.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one field must be provided',
  });

export type UpdateFolderDto = z.infer<typeof UpdateFolderSchema>;
