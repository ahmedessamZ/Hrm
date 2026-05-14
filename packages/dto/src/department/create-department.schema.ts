import { z } from 'zod';

export const CreateDepartmentSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  description: z.string().max(500).optional().nullable(),
  parent_id: z.string().uuid('Invalid parent department ID').optional().nullable(),
  is_active: z.boolean().optional().default(true),
});

export type CreateDepartmentDto = z.infer<typeof CreateDepartmentSchema>;
