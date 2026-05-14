import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const CreateAttendanceRequestSchema = z
  .object({
    type: z.literal('attendance'),
    attendance_type_id: z.string().uuid(),
    reason: z.string().min(1).max(1000),
    request_date: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD'),
    start_time: z.string().regex(TIME_REGEX, 'Must be HH:mm'),
    end_time: z.string().regex(TIME_REGEX, 'Must be HH:mm'),
  })
  .refine((d) => d.end_time > d.start_time, {
    message: 'end_time must be after start_time',
    path: ['end_time'],
  });

export type CreateAttendanceRequestDto = z.infer<typeof CreateAttendanceRequestSchema>;
