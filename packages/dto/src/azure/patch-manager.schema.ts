import { z } from 'zod';

export const PatchManagerSchema = z.object({
  newManagerAzureObjectId: z.string().nullable(),
});

export type PatchManagerDto = z.infer<typeof PatchManagerSchema>;
