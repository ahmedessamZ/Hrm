import { z } from 'zod';

// Build the IANA timezone allowlist once at module load.
// Node 18+ exposes Intl.supportedValuesOf; fall back to a try/catch on
// new Intl.DateTimeFormat for older runtimes.
const ianaTimeZones: ReadonlySet<string> = (() => {
  const supportedValuesOf = (Intl as unknown as {
    supportedValuesOf?: (key: 'timeZone') => string[];
  }).supportedValuesOf;
  if (typeof supportedValuesOf === 'function') {
    return new Set(supportedValuesOf('timeZone'));
  }
  return new Set<string>();
})();

const isValidIanaTimeZone = (value: string): boolean => {
  if (ianaTimeZones.size > 0) {
    return ianaTimeZones.has(value);
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

export const FirstDayOfWeekSchema = z.enum(['sunday', 'monday', 'saturday']);
export const DateFormatSchema = z.enum([
  'YYYY-MM-DD',
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'DD-MM-YYYY',
]);

const jiraProjectKeyRegex = /^[A-Z][A-Z0-9]+$/;

// Plain z.object — unknown keys are silently stripped (matches spec
// Business Rule #1 and Clarification Q7). The service additionally filters
// against PREDEFINED_KEYS as defense-in-depth.
export const UpdateSettingsSchema = z.object({
  company_name: z.string().min(1).max(255).optional(),
  primary_color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, { message: 'Must be #RRGGBB hex' })
    .optional(),
  timezone: z
    .string()
    .refine(isValidIanaTimeZone, {
      message: 'Must be a valid IANA timezone identifier',
    })
    .optional(),
  first_day_of_week: FirstDayOfWeekSchema.optional(),
  date_format: DateFormatSchema.optional(),

  // M17 — Jira Integration settings.
  // The service layer interprets `jira_api_token`'s value per spec
  // Business Rule 10:
  //   - the literal string "********" is a no-op (preserves the existing token)
  //   - `null` clears the stored token
  //   - any other non-empty string is encrypted (AES-256-GCM) and stored.
  // The schema does NOT special-case "********" — accepting it as a valid
  // string is enough; the service decides what to do with the value.
  jira_api_url: z
    .string()
    .url()
    .regex(/^https:\/\//, { message: 'jira_api_url must use https' })
    .max(255)
    .nullable()
    .optional(),
  jira_email: z.string().email().max(255).nullable().optional(),
  jira_api_token: z.string().max(500).nullable().optional(),
  jira_project_key: z
    .string()
    .regex(jiraProjectKeyRegex, {
      message: 'jira_project_key must match /^[A-Z][A-Z0-9]+$/',
    })
    .max(20)
    .nullable()
    .optional(),
});

export type UpdateSettingsDto = z.infer<typeof UpdateSettingsSchema>;
export type FirstDayOfWeek = z.infer<typeof FirstDayOfWeekSchema>;
export type DateFormat = z.infer<typeof DateFormatSchema>;
