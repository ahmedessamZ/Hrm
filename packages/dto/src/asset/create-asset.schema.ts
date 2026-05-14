import { z } from 'zod';

const todayYmd = () => new Date().toISOString().split('T')[0];

// Creatable statuses — `assigned` is explicitly excluded (use /assign endpoint).
const CreatableAssetStatus = z.enum(['available', 'under_repair', 'retired']);

const AssetCondition = z.enum(['excellent', 'good', 'fair', 'poor']);

// Date-only string ('YYYY-MM-DD'). Zod's z.string().date() is strict ISO date.
const DateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Must be an ISO date string (YYYY-MM-DD)' });

export const CreateAssetSchema = z
  .object({
    name: z.string().min(1).max(255),
    description: z.string().max(2000).nullish(),
    serial_number: z.string().min(1).max(255),
    category: z.string().min(1).max(255),
    brand: z.string().max(100).nullish(),
    model: z.string().max(100).nullish(),
    location: z.string().max(255).nullish(),
    warranty_months: z.number().int().min(0).nullish(),
    condition: AssetCondition,
    purchase_date: DateOnly.nullish(),
    purchase_cost: z.number().min(0).nullish(),
    warranty_expires_at: DateOnly.nullish(),
    status: CreatableAssetStatus.optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.purchase_date && val.purchase_date > todayYmd()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['purchase_date'],
        message: 'purchase_date must be in the past or today',
      });
    }
    if (val.warranty_expires_at && val.purchase_date && val.warranty_expires_at <= val.purchase_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['warranty_expires_at'],
        message: 'warranty_expires_at must be after purchase_date',
      });
    }
  });

export type CreateAssetDto = z.infer<typeof CreateAssetSchema>;
