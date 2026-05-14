import { z } from 'zod';

export const CreateJobStageSchema = z.object({
  name: z.string().min(1).max(255),
  order: z.number().int().min(1),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
  email_subject: z.string().max(255).optional(),
  email_body: z.string().optional(),
  send_email: z.boolean().optional(),
  is_default: z.boolean().optional(),
});

export type CreateJobStageDto = z.infer<typeof CreateJobStageSchema>;
