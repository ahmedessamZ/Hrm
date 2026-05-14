import { z } from 'zod';

export const CancelRequestSchema = z.object({
  notes: z.string().max(1000).optional(),
});

export type CancelRequestDto = z.infer<typeof CancelRequestSchema>;
