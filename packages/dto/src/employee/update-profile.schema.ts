import { z } from 'zod';

export const UpdateProfileSchema = z.object({
  personal_email: z.string().email('Invalid email address').max(255).optional().nullable(),
  phone: z.string().max(50).optional(),
  address: z.string().max(500).optional().nullable(),
  emergency_contact_name: z.string().max(255).optional().nullable(),
  emergency_contact_phone: z.string().max(50).optional().nullable(),
});

export type UpdateProfileDto = z.infer<typeof UpdateProfileSchema>;
