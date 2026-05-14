import { z } from 'zod';

export const UpdatePositionSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255).optional(),
  department_id: z.string().uuid('Invalid department ID').optional(),
  description: z.string().max(500).optional().nullable(),
  is_active: z.boolean().optional(),
});

export type UpdatePositionDto = z.infer<typeof UpdatePositionSchema>;
