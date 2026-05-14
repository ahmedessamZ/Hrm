import { z } from 'zod';

export const RegisterDeviceTokenSchema = z.object({
  token: z.string().min(100).max(512),
  platform: z.enum(['android', 'ios']),
});

export type RegisterDeviceTokenDto = z.infer<typeof RegisterDeviceTokenSchema>;
