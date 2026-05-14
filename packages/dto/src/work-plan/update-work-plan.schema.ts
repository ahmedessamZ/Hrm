import { CreateWorkPlanSchema } from './create-work-plan.schema';
import { z } from 'zod';

export const UpdateWorkPlanSchema = CreateWorkPlanSchema.partial();

export type UpdateWorkPlanDto = z.infer<typeof UpdateWorkPlanSchema>;
