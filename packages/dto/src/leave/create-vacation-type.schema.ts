import { z } from 'zod';

export const CreateVacationTypeSchema = z
  .object({
    name: z.string().min(1).max(255),
    balance: z.coerce.number().int().min(1),
    max_days_per_month: z.coerce.number().int().min(1).optional().nullable(),
    max_days_per_week: z.coerce.number().int().min(1).max(7).optional().nullable(),
    unlock_after_months: z.coerce.number().int().min(0).optional().default(0),
    notice_days: z.coerce.number().int().min(0).optional().default(0),
    is_paid: z.coerce.boolean().optional().default(true),
    requires_manager_approval: z.coerce.boolean().optional().default(false),
    requires_hr_approval: z.coerce.boolean().optional().default(true),
    is_active: z.coerce.boolean().optional().default(true),
  })
  .refine(
    (d) =>
      d.max_days_per_month == null || d.max_days_per_month <= d.balance,
    { message: 'max_days_per_month cannot exceed balance', path: ['max_days_per_month'] },
  )
  .refine(
    (d) =>
      d.max_days_per_week == null ||
      d.max_days_per_month == null ||
      d.max_days_per_week <= d.max_days_per_month,
    { message: 'max_days_per_week cannot exceed max_days_per_month', path: ['max_days_per_week'] },
  );

export type CreateVacationTypeDto = z.infer<typeof CreateVacationTypeSchema>;
