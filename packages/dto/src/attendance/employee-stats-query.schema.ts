import { z } from 'zod';

const YYYYMM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const EmployeeStatsQuerySchema = z.object({
  month: z.string().regex(YYYYMM_REGEX).optional(),
});

export type EmployeeStatsQueryDto = z.infer<typeof EmployeeStatsQuerySchema>;
