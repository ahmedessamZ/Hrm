import { z } from 'zod';

// Body for PATCH /api/v1/employee/jira/tasks/:issueKey/status.
// `transition_id` must be one of the issue's available transitions; we
// forward the request to Jira and let Jira reject invalid transitions
// (mapped to 422 in the service layer per spec Business Rule 7).

export const UpdateJiraTaskStatusSchema = z
  .object({
    transition_id: z.string().min(1, { message: 'transition_id is required' }),
  })
  .strict();

export type UpdateJiraTaskStatusDto = z.infer<typeof UpdateJiraTaskStatusSchema>;

// URL path-param schema for `:issueKey` — usable as a standalone
// ZodValidationPipe target on a route param.
export const JiraIssueKeySchema = z
  .string()
  .regex(/^[A-Z][A-Z0-9]+-\d+$/, {
    message: 'issueKey must match the format PROJECT-NNN (e.g. HRM-123)',
  });

export type JiraIssueKey = z.infer<typeof JiraIssueKeySchema>;
