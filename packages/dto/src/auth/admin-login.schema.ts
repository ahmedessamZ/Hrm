import { z } from 'zod';

export const AdminLoginSchema = z.object({
  email: z.string().email('Invalid email address'),
  // No format policy on login — raw value compared against stored bcrypt hash
  password: z.string().min(1, 'Password is required'),
});

export type AdminLoginDto = z.infer<typeof AdminLoginSchema>;
