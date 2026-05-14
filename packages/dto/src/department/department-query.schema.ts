import { z } from 'zod';

const booleanLike = z.preprocess((v) => {
  if (typeof v === 'boolean') return v;
  if (v === 'true') return true;
  if (v === 'false') return false;
  return v;
}, z.boolean());

export const DepartmentQuerySchema = z.object({
  search: z.string().optional(),
  parent_id: z.union([z.string().uuid(), z.literal('null')]).optional(),
  include_children: booleanLike.optional().default(false),
  is_active: z.union([booleanLike, z.literal('all')]).optional(),
  sort_by: z.enum(['name', 'created_at']).default('created_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(15),
});

export type DepartmentQueryDto = z.infer<typeof DepartmentQuerySchema>;
