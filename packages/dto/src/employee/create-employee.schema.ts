import { z } from 'zod';

export const CreateEmployeeSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  email: z.string().email('Invalid email address').max(255),
  password: z.string().min(8, 'Password must be at least 8 characters').max(255),
  personal_email: z.string().email('Invalid email address').max(255).optional().nullable(),
  phone: z.string().min(1, 'Phone is required').max(50),
  business_phone: z.string().max(50).optional().nullable(),
  department_id: z.string().uuid('Invalid department ID'),
  position_id: z.string().uuid('Invalid position ID'),
  reporting_to: z.string().uuid('Invalid employee ID').optional().nullable(),
  date_of_birth: z
    .string()
    .refine((val) => !isNaN(Date.parse(val)), 'Invalid date')
    .optional()
    .nullable(),
  gender: z.enum(['male', 'female'], { message: 'Gender must be male or female' }),
  marital_status: z
    .enum(['single', 'married', 'divorced', 'widowed'])
    .optional()
    .nullable(),
  national_id: z.string().max(20).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  emergency_contact_name: z.string().max(255).optional().nullable(),
  emergency_contact_relation: z.string().max(100).optional().nullable(),
  emergency_contact_phone: z.string().max(50).optional().nullable(),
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
  company_date_of_joining: z
    .string()
    .refine((val) => !isNaN(Date.parse(val)), 'Invalid date'),
  social_insurance_status: z
    .enum(['enrolled', 'not_enrolled', 'pending'])
    .optional()
    .nullable(),
  social_insurance_number: z.string().max(50).optional().nullable(),
});

export type CreateEmployeeDto = z.infer<typeof CreateEmployeeSchema>;
