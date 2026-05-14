import { z } from 'zod';

export const CreateApplicationNoteSchema = z.object({
  note: z.string().min(1).max(5000),
  is_internal: z.boolean().optional().default(true),
});

export type CreateApplicationNoteDto = z.infer<typeof CreateApplicationNoteSchema>;
