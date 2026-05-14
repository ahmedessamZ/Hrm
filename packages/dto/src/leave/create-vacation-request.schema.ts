import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const CreateVacationRequestSchema = z
  .object({
    type: z.literal('vacation'),
    vacation_type_id: z.string().uuid(),
    reason: z.string().min(1).max(1000),
    start_date: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD'),
    end_date: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD'),
  })
  .refine((d) => d.end_date >= d.start_date, {
    message: 'end_date must be on or after start_date',
    path: ['end_date'],
  });

export type CreateVacationRequestDto = z.infer<typeof CreateVacationRequestSchema>;
