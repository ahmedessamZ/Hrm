import { z } from 'zod';

export const ImportEmployeeRowSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  email: z.string().email('Invalid email format').max(255),
  phone: z.string().min(1, 'Phone is required').max(50),
  department_name: z.string().min(1, 'Department name is required'),
  position_name: z.string().min(1, 'Position name is required'),
  gender: z.enum(['male', 'female'], { message: 'Gender must be male or female' }),
  contract_type: z.enum([
    'permanent',
    'fulltime',
    'parttime',
    'freelance',
    'credit_hours',
    'internship',
  ]),
  level: z.enum([
    'internship',
    'entry',
    'junior',
    'mid',
    'senior',
    'lead',
    'manager',
  ]),
  company_date_of_joining: z.string().min(1, 'Joining date is required'),
  personal_email: z.string().email().max(255).optional().nullable(),
  business_phone: z.string().max(50).optional().nullable(),
  date_of_birth: z.string().optional().nullable(),
  marital_status: z
    .enum(['single', 'married', 'divorced', 'widowed'])
    .optional()
    .nullable(),
  national_id: z.string().max(20).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  emergency_contact_name: z.string().max(255).optional().nullable(),
  emergency_contact_relation: z.string().max(100).optional().nullable(),
  emergency_contact_phone: z.string().max(50).optional().nullable(),
  social_insurance_status: z
    .enum(['enrolled', 'not_enrolled', 'pending'])
    .optional()
    .nullable(),
  social_insurance_number: z.string().max(50).optional().nullable(),
});

export type ImportEmployeeRowDto = z.infer<typeof ImportEmployeeRowSchema>;
