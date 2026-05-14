import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const boolFromString = z
  .enum(['true', 'false'])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === 'true'));

export const AttendanceQuerySchema = z.object({
  employee_id: z.string().uuid().optional(),
  department_id: z.string().uuid().optional(),
  date_from: z.string().regex(DATE_REGEX).optional(),
  date_to: z.string().regex(DATE_REGEX).optional(),
  is_late: boolFromString,
  sort_by: z.enum(['date', 'created_at']).default('date'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(15),
});

export type AttendanceQueryDto = z.infer<typeof AttendanceQuerySchema>;
