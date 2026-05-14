import { z } from 'zod';

export const ApproveRequestSchema = z.object({
  notes: z.string().max(1000).optional(),
});

export type ApproveRequestDto = z.infer<typeof ApproveRequestSchema>;
