import { z } from 'zod';

// Body for POST /api/v1/admin/jira/test-connection — optional. Empty body
// tests stored credentials. If any of the four fields is supplied, all four
// are required (per spec Clarification #4 / Business Rule 2). Partial
// payloads are rejected here with 422 via the global validation pipe.

const projectKeyRegex = /^[A-Z][A-Z0-9]+$/;

export const TestJiraConnectionSchema = z
  .object({
    jira_api_url: z
      .string()
      .url()
      .regex(/^https:\/\//, { message: 'jira_api_url must use https' })
      .max(255)
      .optional(),
    jira_email: z.string().email().max(255).optional(),
    jira_api_token: z.string().min(1).max(500).optional(),
    jira_project_key: z.string().regex(projectKeyRegex).max(20).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    const fields: (keyof typeof val)[] = [
      'jira_api_url',
      'jira_email',
      'jira_api_token',
      'jira_project_key',
    ];
    const present = fields.filter((k) => val[k] !== undefined);
    if (present.length === 0) {
      return; // empty body — valid
    }
    if (present.length === 4) {
      return; // all four — valid
    }
    const missing = fields.filter((k) => val[k] === undefined);
    for (const k of missing) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [k],
        message:
          'All four credential fields (jira_api_url, jira_email, jira_api_token, jira_project_key) must be supplied together — or none of them.',
      });
    }
  });

export type TestJiraConnectionDto = z.infer<typeof TestJiraConnectionSchema>;
