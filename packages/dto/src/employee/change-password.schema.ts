import { z } from 'zod';

export const ChangePasswordSchema = z
  .object({
    current_password: z.string().min(1),
    new_password: z.string().min(8).max(100),
    new_password_confirmation: z.string(),
  })
  .refine((d) => d.new_password === d.new_password_confirmation, {
    message: 'i18n:validation.passwords_dont_match',
    path: ['new_password_confirmation'],
  });

export type ChangePasswordDto = z.infer<typeof ChangePasswordSchema>;
