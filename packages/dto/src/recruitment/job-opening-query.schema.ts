import { z } from 'zod';

export const JobOpeningQuerySchema = z.object({
  search: z.string().optional(),
  department_id: z.string().uuid().optional(),
  category_id: z.string().uuid().optional(),
  status: z.enum(['draft', 'open', 'closed', 'archived']).optional(),
  work_type: z.enum(['full_time', 'part_time', 'contract', 'internship']).optional(),
  experience_level: z.enum(['entry', 'junior', 'mid', 'senior', 'lead']).optional(),
  sort_by: z.enum(['title', 'created_at', 'start_date', 'end_date']).optional().default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  per_page: z.coerce.number().int().min(1).max(100).optional().default(15),
});

export type JobOpeningQueryDto = z.infer<typeof JobOpeningQuerySchema>;
