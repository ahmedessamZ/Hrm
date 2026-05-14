import { z } from 'zod';

export const EscalateRequestSchema = z.object({
  escalated_to: z.string().uuid(),
});

export type EscalateRequestDto = z.infer<typeof EscalateRequestSchema>;
