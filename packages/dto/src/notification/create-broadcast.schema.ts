import { z } from 'zod';

export const CreateBroadcastSchema = z
  .object({
    title: z.string().min(1).max(255),
    body: z.string().min(1),
    type: z.enum(['announcement', 'reminder', 'alert', 'system']).default('announcement'),
    target_type: z.enum(['all', 'department', 'position', 'individual']),
    target_ids: z.array(z.string().uuid()).optional(),
    data: z.record(z.string()).optional(),
    send_push: z.boolean().default(true),
  })
  .superRefine((val, ctx) => {
    if (val.target_type !== 'all' && (!val.target_ids || val.target_ids.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'target_ids is required when target_type is not "all"',
        path: ['target_ids'],
      });
    }
  });

export type CreateBroadcastDto = z.infer<typeof CreateBroadcastSchema>;
