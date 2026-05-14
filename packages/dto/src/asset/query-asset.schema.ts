import { z } from 'zod';

// Note on pagination param name: M10 uses `limit` (matches shared PaginationMeta in
// @hrm/types). M04/M05 legacy modules use `per_page`. Reconciling the legacy modules
// is out of scope for M10 (would touch unrelated code); the inconsistency is tracked
// separately.

export const QueryAssetSchema = z.object({
  search: z.string().optional(),
  category: z.string().optional(),
  status: z.enum(['available', 'assigned', 'under_repair', 'retired']).optional(),
  condition: z.enum(['excellent', 'good', 'fair', 'poor']).optional(),
  assigned_to: z.string().uuid().optional(),
  sort_by: z
    .enum(['name', 'category', 'status', 'purchase_date', 'created_at'])
    .default('created_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});

export type QueryAssetDto = z.infer<typeof QueryAssetSchema>;

// Employee portal query — only pagination params.
export const EmployeeAssetQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});

export type EmployeeAssetQueryDto = z.infer<typeof EmployeeAssetQuerySchema>;
