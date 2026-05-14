import { z } from 'zod';

export const UpdateVacationTypeSchema = z
  .object({
    name: z.string().min(1).max(255).optional(),
    balance: z.coerce.number().int().min(1).optional(),
    max_days_per_month: z.coerce.number().int().min(1).optional().nullable(),
    max_days_per_week: z.coerce.number().int().min(1).max(7).optional().nullable(),
    unlock_after_months: z.coerce.number().int().min(0).optional(),
    notice_days: z.coerce.number().int().min(0).optional(),
    is_paid: z.coerce.boolean().optional(),
    requires_manager_approval: z.coerce.boolean().optional(),
    requires_hr_approval: z.coerce.boolean().optional(),
    is_active: z.coerce.boolean().optional(),
  })
  .refine(
    (d) =>
      d.max_days_per_month == null ||
      d.balance == null ||
      d.max_days_per_month <= d.balance,
    { message: 'max_days_per_month cannot exceed balance', path: ['max_days_per_month'] },
  )
  .refine(
    (d) =>
      d.max_days_per_week == null ||
      d.max_days_per_month == null ||
      d.max_days_per_week <= d.max_days_per_month,
    { message: 'max_days_per_week cannot exceed max_days_per_month', path: ['max_days_per_week'] },
  );

export type UpdateVacationTypeDto = z.infer<typeof UpdateVacationTypeSchema>;
