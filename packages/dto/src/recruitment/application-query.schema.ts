import { z } from 'zod';

export const ApplicationQuerySchema = z.object({
  search: z.string().optional(),
  job_id: z.string().uuid().optional(),
  stage_id: z.string().uuid().optional(),
  status: z.enum(['new', 'in_review', 'shortlisted', 'rejected', 'hired']).optional(),
  sort_by: z.enum(['applied_at', 'first_name', 'last_name']).optional().default('applied_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  per_page: z.coerce.number().int().min(1).max(100).optional().default(15),
});

export type ApplicationQueryDto = z.infer<typeof ApplicationQuerySchema>;
