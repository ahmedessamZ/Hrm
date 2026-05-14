import { z } from 'zod';

export const CreateJobOpeningSchema = z.object({
  title: z.string().min(1).max(255),
  department_id: z.string().uuid(),
  position_id: z.string().uuid(),
  job_category_id: z.string().uuid().optional(),
  work_type: z.enum(['full_time', 'part_time', 'contract', 'internship']),
  work_mode: z.enum(['remote', 'onsite', 'hybrid']).optional(),
  experience_level: z.enum(['entry', 'junior', 'mid', 'senior', 'lead']),
  short_description: z.string().min(1).max(500),
  long_description: z.string().optional(),
  requirements: z.string().optional(),
  benefits: z.string().optional(),
  start_date: z.string().datetime({ offset: true }).or(z.string().date()),
  end_date: z.string().datetime({ offset: true }).or(z.string().date()).optional(),
  custom_question_ids: z.array(z.string().uuid()).optional(),
});

export type CreateJobOpeningDto = z.infer<typeof CreateJobOpeningSchema>;
