import { z } from 'zod';

export const CreateApplicationSchema = z.object({
  job_opening_id: z.string().uuid(),
  first_name: z.string().min(1).max(255),
  last_name: z.string().min(1).max(255),
  applicant_email: z.string().email(),
  applicant_phone: z.string().max(50).optional(),
  linkedin_url: z.string().url().max(500).optional(),
  cover_letter: z.string().optional(),
  years_of_experience: z.number().int().min(0).optional().default(0),
  answers: z
    .array(z.object({ question_id: z.string().uuid(), answer: z.string() }))
    .optional()
    .default([]),
});

export type CreateApplicationDto = z.infer<typeof CreateApplicationSchema>;
