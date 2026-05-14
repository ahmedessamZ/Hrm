import { z } from 'zod';

export const QrCheckInSchema = z.object({
  code: z.string().length(64).regex(/^[a-f0-9]{64}$/),
});

export type QrCheckInDto = z.infer<typeof QrCheckInSchema>;
