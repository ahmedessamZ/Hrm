import { z } from 'zod';
import { CreateEmployeeSchema } from './create-employee.schema';

export const UpdateEmployeeSchema = CreateEmployeeSchema.partial().extend({
  status: z.enum(['active', 'inactive', 'probation', 'suspended', 'terminated']).optional(),
});

export type UpdateEmployeeDto = z.infer<typeof UpdateEmployeeSchema>;
