import { z } from 'zod';

const isActiveSchema = z
  .enum(['true', 'false', 'all'])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === 'all' ? 'all' : v === 'true'));

export const WorkPlanQuerySchema = z.object({
  search: z.string().optional(),
  is_active: isActiveSchema,
  sort_by: z.enum(['name', 'created_at']).default('created_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(15),
});

export type WorkPlanQueryDto = z.infer<typeof WorkPlanQuerySchema>;
