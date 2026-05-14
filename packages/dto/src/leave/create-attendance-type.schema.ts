import { z } from 'zod';

export const CreateAttendanceTypeSchema = z
  .object({
    name: z.string().min(1).max(255),
    description: z.string().max(1000).optional().nullable(),
    has_limit: z.coerce.boolean().optional().default(false),
    max_hours_per_month: z.coerce.number().int().min(1).optional().nullable(),
    max_requests_per_month: z.coerce.number().int().min(1).optional().nullable(),
    max_hours_per_request: z.coerce.number().min(0.5).optional().nullable(),
    requires_approval: z.coerce.boolean().optional().default(false),
    is_active: z.coerce.boolean().optional().default(true),
  })
  .refine(
    (d) =>
      !d.has_limit ||
      d.max_hours_per_month != null ||
      d.max_requests_per_month != null ||
      d.max_hours_per_request != null,
    {
      message:
        'At least one limit field must be set when has_limit is true',
      path: ['has_limit'],
    },
  );

export type CreateAttendanceTypeDto = z.infer<typeof CreateAttendanceTypeSchema>;
