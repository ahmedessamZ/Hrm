import { z } from 'zod';

export const MoveApplicationStageSchema = z.object({
  stage_id: z.string().uuid(),
  send_email: z.boolean().optional().default(true),
});

export type MoveApplicationStageDto = z.infer<typeof MoveApplicationStageSchema>;
