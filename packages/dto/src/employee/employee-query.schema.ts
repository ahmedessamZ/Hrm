import { z } from 'zod';

export const EmployeeQuerySchema = z.object({
  search: z.string().optional(),
  department_id: z.string().uuid().optional(),
  position_id: z.string().uuid().optional(),
  status: z.enum(['active', 'inactive', 'probation', 'suspended', 'terminated']).optional(),
  level: z
    .enum(['internship', 'entry', 'junior', 'mid', 'senior', 'lead', 'manager'])
    .optional(),
  contract_type: z
    .enum([
      'permanent',
      'fulltime',
      'parttime',
      'freelance',
      'credit_hours',
      'internship',
    ])
    .optional(),
  sort_by: z
    .enum(['name', 'email', 'employee_id', 'created_at', 'company_date_of_joining'])
    .default('created_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(15),
});

export type EmployeeQueryDto = z.infer<typeof EmployeeQuerySchema>;
