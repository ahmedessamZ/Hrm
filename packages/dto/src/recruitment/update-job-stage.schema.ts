import { z } from 'zod';
import { CreateJobStageSchema } from './create-job-stage.schema';

export const UpdateJobStageSchema = CreateJobStageSchema.partial();

export type UpdateJobStageDto = z.infer<typeof UpdateJobStageSchema>;
