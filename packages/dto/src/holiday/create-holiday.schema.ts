import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export const CreateHolidaySchema = z
  .object({
    name: z.string().min(1).max(255),
    date: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD'),
    end_date: z
      .string()
      .regex(DATE_REGEX, 'Must be YYYY-MM-DD')
      .optional()
      .nullable(),
    description: z.string().max(500).optional().nullable(),
    type: z.enum(['public', 'religious', 'national', 'company']),
    is_recurring: z.coerce.boolean(),
    is_paid: z.coerce.boolean().optional().default(true),
    departments: z.array(z.string().uuid()).optional().nullable(),
    color: z
      .string()
      .regex(HEX_COLOR_REGEX, 'Must be a hex color like #3B82F6')
      .optional()
      .default('#3B82F6'),
    is_active: z.coerce.boolean().optional().default(true),
  })
  .refine((d) => d.end_date == null || d.end_date >= d.date, {
    // i18n: prefix tells `ZodValidationPipe` (API) and BroadcastForm-style
    // resolvers (web) to look this up as a translation key. Keys live in
    // apps/api/src/i18n/{en,ar}/validation.json (server) and
    // apps/web/messages/{en,ar}.json under `validation.*` (client).
    message: 'i18n:validation.holiday_end_before_start',
    path: ['end_date'],
  })
  .refine(
    (d) =>
      !d.is_recurring ||
      d.end_date == null ||
      d.end_date.slice(0, 4) === d.date.slice(0, 4),
    {
      message: 'i18n:validation.holiday_recurring_cross_year',
      path: ['end_date'],
    },
  );

export type CreateHolidayDto = z.infer<typeof CreateHolidaySchema>;
