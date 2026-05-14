import { z } from 'zod';

const DateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Must be an ISO date string (YYYY-MM-DD)' });

export const UpdateMedicalRecordSchema = z
  .object({
    insurance_status:   z.enum(['not_applicable', 'pending', 'done']).optional(),
    insurance_relation: z.enum(['self', 'spouse', 'child', 'parent']).optional(),
    insurance_number:   z.string().max(100).nullish(),
    annual_cost:        z.number().min(0).max(9999999999.99).optional(),
    monthly_cost:       z.number().min(0).max(9999999999.99).optional(),
    activation_date:    DateOnly.nullish(),
    deactivation_date:  DateOnly.nullish(),
    notes:              z.string().max(2000).nullish(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.activation_date && val.deactivation_date && val.deactivation_date < val.activation_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deactivation_date'],
        message: 'deactivation_date must be on or after activation_date',
      });
    }
  });

export type UpdateMedicalRecordDto = z.infer<typeof UpdateMedicalRecordSchema>;
