import { z } from 'zod';

export const PublicCareersQuerySchema = z.object({
  search: z.string().optional(),
  department_id: z.string().uuid().optional(),
  category_id: z.string().uuid().optional(),
  work_type: z.enum(['full_time', 'part_time', 'contract', 'internship']).optional(),
  experience_level: z.enum(['entry', 'junior', 'mid', 'senior', 'lead']).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  per_page: z.coerce.number().int().min(1).max(100).optional().default(15),
});

export type PublicCareersQueryDto = z.infer<typeof PublicCareersQuerySchema>;

export const PublicApplySchema = z.object({
  first_name: z.string().min(1).max(255),
  last_name: z.string().min(1).max(255),
  applicant_email: z.string().email(),
  applicant_phone: z.string().max(50).optional(),
  linkedin_url: z.string().url().max(500).optional(),
  cover_letter: z.string().optional(),
  years_of_experience: z.coerce.number().int().min(0).optional().default(0),
  answers: z
    .string()
    .optional()
    .transform((val, ctx) => {
      if (!val) return [] as { question_id: string; answer: string }[];
      let parsed: unknown;
      try {
        parsed = JSON.parse(val);
      } catch {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'answers must be valid JSON' });
        return z.NEVER;
      }
      const result = z
        .array(z.object({ question_id: z.string().uuid(), answer: z.string() }))
        .safeParse(parsed);
      if (!result.success) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'answers must be an array of {question_id, answer}' });
        return z.NEVER;
      }
      return result.data;
    }),
});

export type PublicApplyDto = z.infer<typeof PublicApplySchema>;
