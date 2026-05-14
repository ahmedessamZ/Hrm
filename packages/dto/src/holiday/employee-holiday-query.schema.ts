import { z } from 'zod';

export const EmployeeHolidayQuerySchema = z.object({
  year: z.coerce.number().int().min(1900).max(2100).optional(),
  upcoming: z.coerce.boolean().optional().default(false),
});

export type EmployeeHolidayQueryDto = z.infer<typeof EmployeeHolidayQuerySchema>;
