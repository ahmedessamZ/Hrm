import { z } from 'zod';

export const QueryQrCodeSchema = z.object({
  is_active: z.enum(['true', 'false']).transform(v => v === 'true').optional(),
  is_expired: z.enum(['true', 'false']).transform(v => v === 'true').optional(),
  sort_by: z.enum(['created_at', 'expires_at']).default('created_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
});

export type QueryQrCodeDto = z.infer<typeof QueryQrCodeSchema>;
