import { z } from 'zod';

export const GenerateQrCodeSchema = z.object({
  expires_in_hours: z.number().int().min(1).max(24).optional().default(10),
});

export type GenerateQrCodeDto = z.infer<typeof GenerateQrCodeSchema>;
