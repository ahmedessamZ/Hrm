import { z } from 'zod';

export const UpdateApplicationStatusSchema = z.object({
  status: z.enum(['new', 'in_review', 'shortlisted', 'rejected', 'hired']),
});

export type UpdateApplicationStatusDto = z.infer<typeof UpdateApplicationStatusSchema>;
