import { z } from 'zod';

export const AssignAssetSchema = z
  .object({
    employee_id: z.string().uuid(),
  })
  .strict();

export type AssignAssetDto = z.infer<typeof AssignAssetSchema>;
