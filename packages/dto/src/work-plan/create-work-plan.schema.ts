import { z } from 'zod';

const HM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const WORKING_DAY = z.enum([
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
]);

export const CreateWorkPlanSchema = z.object({
  name: z.string().min(1).max(255),
  start_time: z.string().regex(HM_REGEX, 'Must be HH:mm'),
  end_time: z.string().regex(HM_REGEX, 'Must be HH:mm'),
  working_days: z.array(WORKING_DAY).min(1),
  grace_period_minutes: z.coerce.number().int().min(0).max(60).default(0),
  permission_minutes: z.coerce.number().int().min(0).max(120).default(0),
  is_default: z.coerce.boolean().default(false),
  is_active: z.coerce.boolean().default(true),
});

export type CreateWorkPlanDto = z.infer<typeof CreateWorkPlanSchema>;
