import { z } from 'zod';

export const QueryEmployeeNotificationSchema = z.object({
  is_read: z.preprocess((v) => {
    if (v === 'true') return true;
    if (v === 'false') return false;
    return v;
  }, z.boolean().optional()),
  type: z.enum(['announcement', 'reminder', 'alert', 'system']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});

export type QueryEmployeeNotificationDto = z.infer<typeof QueryEmployeeNotificationSchema>;
