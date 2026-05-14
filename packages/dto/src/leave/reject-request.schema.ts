import { z } from 'zod';

export const RejectRequestSchema = z.object({
  rejection_reason: z.string().min(1).max(1000),
});

export type RejectRequestDto = z.infer<typeof RejectRequestSchema>;
