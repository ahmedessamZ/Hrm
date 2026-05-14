import { z } from 'zod';

// Query params for GET /api/v1/employee/jira/tasks. Pagination is cursor-based
// via `next_page_token` (per spec Clarification #6 — Atlassian's
// `/rest/api/3/search/jql` replacement uses cursor pagination).

export const QueryJiraTasksSchema = z.object({
  status: z
    .enum(['to_do', 'in_progress', 'done', 'all'])
    .optional()
    .default('all'),
  sort_by: z
    .enum(['updated', 'created', 'priority'])
    .optional()
    .default('updated'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  next_page_token: z.string().min(1).max(500).optional(),
});

export type QueryJiraTasksDto = z.infer<typeof QueryJiraTasksSchema>;
