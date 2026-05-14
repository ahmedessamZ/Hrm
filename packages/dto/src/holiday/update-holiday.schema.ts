import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export const UpdateHolidaySchema = z
  .object({
    name: z.string().min(1).max(255).optional(),
    date: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD').optional(),
    end_date: z
      .string()
      .regex(DATE_REGEX, 'Must be YYYY-MM-DD')
      .optional()
      .nullable(),
    description: z.string().max(500).optional().nullable(),
    type: z.enum(['public', 'religious', 'national', 'company']).optional(),
    is_recurring: z.coerce.boolean().optional(),
    is_paid: z.coerce.boolean().optional(),
    departments: z.array(z.string().uuid()).optional().nullable(),
    color: z
      .string()
      .regex(HEX_COLOR_REGEX, 'Must be a hex color like #3B82F6')
      .optional(),
    is_active: z.coerce.boolean().optional(),
  })
  .refine(
    (d) =>
      d.end_date == null || d.date == null || d.end_date >= d.date,
    {
      // See CreateHolidaySchema for the i18n: convention.
      message: 'i18n:validation.holiday_end_before_start',
      path: ['end_date'],
    },
  )
  .refine(
    (d) =>
      !d.is_recurring ||
      d.end_date == null ||
      d.date == null ||
      d.end_date.slice(0, 4) === d.date.slice(0, 4),
    {
      message: 'i18n:validation.holiday_recurring_cross_year',
      path: ['end_date'],
    },
  );

export type UpdateHolidayDto = z.infer<typeof UpdateHolidaySchema>;
