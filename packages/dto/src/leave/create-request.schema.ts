import { z } from 'zod';
import { CreateVacationRequestSchema } from './create-vacation-request.schema';
import { CreateAttendanceRequestSchema } from './create-attendance-request.schema';

export const CreateLeaveRequestSchema = z.union([
  CreateVacationRequestSchema,
  CreateAttendanceRequestSchema,
]);

export type CreateLeaveRequestDto = z.infer<typeof CreateLeaveRequestSchema>;
