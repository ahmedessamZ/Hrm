import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const RequestQuerySchema = z.object({
  status: z
    .enum(['pending', 'approved', 'rejected', 'cancelled', 'escalated'])
    .optional(),
  stage: z.enum(['manager_review', 'hr_review']).optional(),
  type: z.enum(['vacation', 'attendance']).optional(),
  employee_id: z.string().uuid().optional(),
  department_id: z.string().uuid().optional(),
  date_from: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD').optional(),
  date_to: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD').optional(),
  sort_by: z.enum(['created_at', 'start_date', 'status']).optional().default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  per_page: z.coerce.number().int().min(1).max(100).optional().default(15),
});

export type RequestQueryDto = z.infer<typeof RequestQuerySchema>;

export const ManagerToReviewQuerySchema = z.object({
  type: z.enum(['vacation', 'attendance']).optional(),
  employee_id: z.string().uuid().optional(),
  date_from: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD').optional(),
  date_to: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD').optional(),
  sort_by: z.enum(['created_at', 'start_date']).optional().default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  per_page: z.coerce.number().int().min(1).max(100).optional().default(15),
});

export type ManagerToReviewQueryDto = z.infer<typeof ManagerToReviewQuerySchema>;

export const TeamRequestQuerySchema = z.object({
  status: z
    .enum(['pending', 'approved', 'rejected', 'cancelled', 'escalated'])
    .optional(),
  stage: z.enum(['manager_review', 'hr_review']).optional(),
  type: z.enum(['vacation', 'attendance']).optional(),
  employee_id: z.string().uuid().optional(),
  date_from: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD').optional(),
  date_to: z.string().regex(DATE_REGEX, 'Must be YYYY-MM-DD').optional(),
  sort_by: z.enum(['created_at', 'start_date', 'status']).optional().default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  per_page: z.coerce.number().int().min(1).max(100).optional().default(15),
});

export type TeamRequestQueryDto = z.infer<typeof TeamRequestQuerySchema>;

export const BalanceQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export type BalanceQueryDto = z.infer<typeof BalanceQuerySchema>;
