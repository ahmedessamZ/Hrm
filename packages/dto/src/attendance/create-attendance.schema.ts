import { z } from 'zod';

const HM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const CreateAttendanceSchema = z.object({
  employee_id: z.string().uuid(),
  date: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD'),
  check_in_time: z.string().regex(HM_REGEX, 'Must be HH:mm'),
  check_out_time: z.string().regex(HM_REGEX, 'Must be HH:mm').optional().nullable(),
  late_minutes: z.coerce.number().int().min(0).optional().default(0),
  notes: z.string().max(500).optional().nullable(),
});

export type CreateAttendanceDto = z.infer<typeof CreateAttendanceSchema>;
