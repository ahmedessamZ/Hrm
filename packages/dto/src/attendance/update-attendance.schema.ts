import { z } from 'zod';

const HM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const UpdateAttendanceSchema = z.object({
  check_in_time: z.string().regex(HM_REGEX).optional(),
  check_out_time: z.string().regex(HM_REGEX).optional().nullable(),
  late_minutes: z.coerce.number().int().min(0).optional(),
  notes: z.string().max(500).optional().nullable(),
});

export type UpdateAttendanceDto = z.infer<typeof UpdateAttendanceSchema>;
