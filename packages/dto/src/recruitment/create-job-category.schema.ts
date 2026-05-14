import { z } from 'zod';

export const CreateJobCategorySchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  is_active: z.boolean().optional().default(true),
});

export type CreateJobCategoryDto = z.infer<typeof CreateJobCategorySchema>;
