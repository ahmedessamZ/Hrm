import { z } from 'zod';

export const QueryMedicalRecordSchema = z.object({
  search:             z.string().optional(),
  employee_id:        z.string().uuid().optional(),
  insurance_status:   z.enum(['not_applicable', 'pending', 'done']).optional(),
  insurance_relation: z.enum(['self', 'spouse', 'child', 'parent']).optional(),
  sort_by:            z.enum(['created_at', 'annual_cost', 'monthly_cost', 'activation_date']).default('created_at'),
  sort_order:         z.enum(['asc', 'desc']).default('desc'),
  page:               z.coerce.number().int().min(1).default(1),
  limit:              z.coerce.number().int().min(1).max(100).default(15),
});

export type QueryMedicalRecordDto = z.infer<typeof QueryMedicalRecordSchema>;
