import { z } from 'zod';

// Note: UpdateAssetSchema allows `status='retired'`, `'available'`, `'under_repair'`
// (no `assigned`). `assigned_to` and `assigned_at` are rejected via .strict() to
// prevent clients from writing those server-controlled fields.

const UpdatableAssetStatus = z.enum(['available', 'under_repair', 'retired']);
const AssetCondition = z.enum(['excellent', 'good', 'fair', 'poor']);
const DateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Must be an ISO date string (YYYY-MM-DD)' });

export const UpdateAssetSchema = z
  .object({
    name: z.string().min(1).max(255).optional(),
    description: z.string().max(2000).nullish(),
    serial_number: z.string().min(1).max(255).optional(),
    category: z.string().min(1).max(255).optional(),
    brand: z.string().max(100).nullish(),
    model: z.string().max(100).nullish(),
    location: z.string().max(255).nullish(),
    warranty_months: z.number().int().min(0).nullish(),
    condition: AssetCondition.optional(),
    purchase_date: DateOnly.nullish(),
    purchase_cost: z.number().min(0).nullish(),
    warranty_expires_at: DateOnly.nullish(),
    status: UpdatableAssetStatus.optional(),
  })
  .strict() // rejects extra keys (including assigned_to, assigned_at, asset_id, is_active)
  .superRefine((val, ctx) => {
    if (val.purchase_date && val.warranty_expires_at && val.warranty_expires_at <= val.purchase_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['warranty_expires_at'],
        message: 'warranty_expires_at must be after purchase_date',
      });
    }
  });

export type UpdateAssetDto = z.infer<typeof UpdateAssetSchema>;
