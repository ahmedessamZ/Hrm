import { z } from 'zod';

export const PatchLicensesSchema = z.object({
  addLicenses: z.array(z.string().uuid()).default([]),
  removeLicenses: z.array(z.string().uuid()).default([]),
});

export type PatchLicensesDto = z.infer<typeof PatchLicensesSchema>;
