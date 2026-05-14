import { z } from 'zod';
import { CreateJobCategorySchema } from './create-job-category.schema';

export const UpdateJobCategorySchema = CreateJobCategorySchema.partial();

export type UpdateJobCategoryDto = z.infer<typeof UpdateJobCategorySchema>;
