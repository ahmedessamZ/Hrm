import { z } from 'zod';

export const CreatePositionSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  department_id: z.string().uuid('Invalid department ID'),
  description: z.string().max(500).optional().nullable(),
  is_active: z.boolean().optional().default(true),
});

export type CreatePositionDto = z.infer<typeof CreatePositionSchema>;
