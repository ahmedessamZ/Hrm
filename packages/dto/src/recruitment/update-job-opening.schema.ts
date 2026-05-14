import { z } from 'zod';
import { CreateJobOpeningSchema } from './create-job-opening.schema';

export const UpdateJobOpeningSchema = CreateJobOpeningSchema.partial().extend({
  status: z.enum(['draft', 'open', 'closed', 'archived']).optional(),
});

export type UpdateJobOpeningDto = z.infer<typeof UpdateJobOpeningSchema>;
