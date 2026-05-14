import { z } from 'zod';

export const QueryDeviceTokenSchema = z.object({
  platform: z.enum(['android', 'ios']),
});

export type QueryDeviceTokenDto = z.infer<typeof QueryDeviceTokenSchema>;
