import { z } from 'zod';

export const AdminHolidayQuerySchema = z.object({
  year: z.coerce.number().int().min(1900).max(2100).optional(),
  department_id: z.string().uuid().optional(),
  is_recurring: z.coerce.boolean().optional(),
  search: z.string().max(100).optional(),
  include_inactive: z.coerce.boolean().optional().default(false),
  page: z.coerce.number().int().min(1).optional().default(1),
  per_page: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export type AdminHolidayQueryDto = z.infer<typeof AdminHolidayQuerySchema>;
