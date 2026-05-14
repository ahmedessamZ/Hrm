import { z } from 'zod';

export const UpdateAttendanceTypeSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(1000).optional().nullable(),
  has_limit: z.coerce.boolean().optional(),
  max_hours_per_month: z.coerce.number().int().min(1).optional().nullable(),
  max_requests_per_month: z.coerce.number().int().min(1).optional().nullable(),
  max_hours_per_request: z.coerce.number().min(0.5).optional().nullable(),
  requires_approval: z.coerce.boolean().optional(),
  is_active: z.coerce.boolean().optional(),
});

export type UpdateAttendanceTypeDto = z.infer<typeof UpdateAttendanceTypeSchema>;
