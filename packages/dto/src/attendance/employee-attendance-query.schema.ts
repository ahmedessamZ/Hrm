import { z } from 'zod';

const YYYYMM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const EmployeeAttendanceQuerySchema = z.object({
  month: z.string().regex(YYYYMM_REGEX, 'Must be YYYY-MM').optional(),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(31).default(31),
});

export type EmployeeAttendanceQueryDto = z.infer<typeof EmployeeAttendanceQuerySchema>;
