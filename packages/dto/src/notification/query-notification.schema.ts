import { z } from 'zod';

export const QueryNotificationSchema = z.object({
  search: z.string().optional(),
  type: z.enum(['announcement', 'reminder', 'alert', 'system']).optional(),
  target_type: z.enum(['all', 'department', 'position', 'individual']).optional(),
  sort_by: z.enum(['created_at', 'recipients_count']).default('created_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});

export type QueryNotificationDto = z.infer<typeof QueryNotificationSchema>;
