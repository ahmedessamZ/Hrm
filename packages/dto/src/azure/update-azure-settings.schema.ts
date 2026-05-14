import { z } from 'zod';

export const UpdateAzureSettingsSchema = z.object({
  tenantId: z.string().min(1),
  clientId: z.string().min(1),
  clientSecret: z.string().min(1).optional(),
  redirectUri: z.string().url().optional(),
  gracePeriodDays: z.number().int().min(0).max(90).optional(),
});

export type UpdateAzureSettingsDto = z.infer<typeof UpdateAzureSettingsSchema>;
