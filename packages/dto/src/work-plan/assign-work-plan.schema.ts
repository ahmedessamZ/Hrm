import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const AssignWorkPlanSchema = z
  .object({
    employee_ids: z.array(z.string().uuid()).min(1),
    effective_from: z.string().regex(DATE_REGEX),
    effective_to: z.string().regex(DATE_REGEX).optional().nullable(),
  })
  .refine(
    (v) => !v.effective_to || v.effective_to > v.effective_from,
    { message: 'effective_to must be after effective_from', path: ['effective_to'] },
  );

export type AssignWorkPlanDto = z.infer<typeof AssignWorkPlanSchema>;
