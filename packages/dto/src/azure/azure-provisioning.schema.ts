import { z } from 'zod';

export const AzureProvisioningSchema = z.object({
  displayName: z.string().min(1).max(256),
  upn: z.string().email(),
  givenName: z.string().max(64).optional(),
  surname: z.string().max(64).optional(),
  usageLocation: z.string().length(2).optional(),
  passwordStrategy: z.enum(['auto_generate', 'invite_email']),
  managerAzureObjectId: z.string().uuid().optional().nullable(),
  licenseSkuIds: z.array(z.string().uuid()).default([]),
});

export type AzureProvisioningDto = z.infer<typeof AzureProvisioningSchema>;
