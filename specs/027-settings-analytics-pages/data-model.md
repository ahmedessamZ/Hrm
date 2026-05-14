# Phase 1 — Data Model: M027 Settings & Analytics Pages

No database tables. No new Prisma models. No new `@hrm/types` entries. This document captures the **frontend-local** types and form schemas the implementer needs.

---

## Imported from `@hrm/types`

```ts
// packages/types/src/setting.ts
import type {
  SettingsResource,
  PublicSettingsResource,
  LogoVariant,
  LogoUploadResource,
} from '@hrm/types';

// packages/types/src/analytics.ts
import type { AdminOverviewData, UpcomingBirthdayItem } from '@hrm/types';

// packages/types/src/file.ts
import type { FileResource } from '@hrm/types';
```

`SettingsResource` already covers every persisted field. Note the M17 Jira fields (`jira_api_url`, `jira_email`, `jira_api_token`, `jira_project_key`) are **read-only** from M027's perspective — the M14 controller exposes a separate endpoint for Jira credential management. The form does NOT include them.

---

## Form Schemas (Zod, new — frontend only)

### `SettingsFormValues`

Drives the main `SettingsForm`. Maps 1-to-1 with M14's PUT body.

```ts
// apps/web/components/dashboard/settings/SettingsForm.tsx (or a sibling schemas.ts)
import { z } from 'zod';

const HEX = /^#[0-9A-F]{6}$/i;

export const SettingsFormSchema = z.object({
  company_name: z
    .string()
    .trim()
    .min(1, { message: 'i18n:settings.companyInfo.errors.required' })
    .max(120, { message: 'i18n:settings.companyInfo.errors.tooLong' }),

  primary_color: z
    .string()
    .trim()
    .transform((v) => (v.startsWith('#') ? v : `#${v}`).toUpperCase())
    .pipe(z.string().regex(HEX, { message: 'i18n:settings.branding.errors.invalidHex' })),

  timezone: z.string().refine(
    (v) => Intl.supportedValuesOf('timeZone').includes(v),
    { message: 'i18n:settings.regional.errors.invalidTimezone' },
  ),

  first_day_of_week: z.enum(['sunday', 'monday', 'saturday']),

  date_format: z.enum(['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'DD-MM-YYYY']),
});

export type SettingsFormValues = z.infer<typeof SettingsFormSchema>;
```

**Default values** (used by `useForm({ defaultValues })`):

```ts
function toFormValues(s: SettingsResource): SettingsFormValues {
  return {
    company_name: s.company_name,
    primary_color: s.primary_color,
    timezone: s.timezone,
    first_day_of_week: s.first_day_of_week,
    date_format: s.date_format,
  };
}
```

Note: logos are NOT part of `SettingsFormValues`. They are managed via dedicated mutations (`useUploadLogo`, `useDeleteLogo`) and the parent form simply renders the latest URLs from `useSettings()`.

---

## Pure validators

`apps/web/lib/validators/logo-file.ts`:

```ts
export const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
export const ACCEPTED_LOGO_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/svg+xml',
]);

export type LogoValidationResult =
  | { ok: true }
  | { ok: false; key: 'tooLarge' | 'invalidType' };

export function validateLogoFile(file: File): LogoValidationResult {
  if (file.size > MAX_LOGO_BYTES) return { ok: false, key: 'tooLarge' };
  if (!ACCEPTED_LOGO_MIME.has(file.type)) return { ok: false, key: 'invalidType' };
  return { ok: true };
}
```

The validator returns a translation **key** (not a translated string) so the caller can localize via `useTranslations()`. This matches the project-wide pattern.

---

## Color preset palette

`apps/web/components/dashboard/settings/ColorPicker.tsx` (module-level constant):

```ts
export const COLOR_PRESETS = [
  '#3B82F6', // blue-500
  '#10B981', // emerald-500
  '#8B5CF6', // violet-500
  '#F59E0B', // amber-500
  '#EF4444', // red-500
  '#EC4899', // pink-500
  '#06B6D4', // cyan-500
  '#6366F1', // indigo-500
] as const;

export type ColorPreset = (typeof COLOR_PRESETS)[number];
```

---

## Permission constants (added to `lib/permissions.ts`)

```ts
export const PERMISSIONS = {
  // ... existing keys
  SETTINGS_VIEW: 'settings.view',
  SETTINGS_UPDATE: 'settings.update',
} as const;
```

Mirrors the API's `apps/api/src/rbac/constants/permissions.ts`.

---

## TanStack Query key schema

| Key | Used by | Invalidated by |
|---|---|---|
| `['public-settings']` | `usePublicSettings()` — dashboard shell branding (no permission required) | `useUpdateSettings`, `useUploadLogo`, `useDeleteLogo` mutations |
| `['settings']` | `useSettings()` — Settings page form (requires `SETTINGS_VIEW`) | `useUpdateSettings`, `useUploadLogo`, `useDeleteLogo` mutations |
| `['analytics', 'overview']` | `useAnalyticsOverview()` (5-min refetch, paused when tab is hidden) | N/A (auto-refresh only) |

No optimistic updates. No `setQueryData` calls. Both `['settings']` and `['public-settings']` are invalidated on every settings mutation so the admin form and the dashboard shell remain in sync.

---

## API request shapes (consumed)

See [contracts/settings.api.md](./contracts/settings.api.md) and [contracts/analytics.api.md](./contracts/analytics.api.md) for full request/response samples. Summary:

| Endpoint | Method | Body | Returns |
|---|---|---|---|
| `/settings/public` | GET | — | `ApiResponse<PublicSettingsResource>` |
| `/admin/settings` | GET | — | `ApiResponse<SettingsResource>` |
| `/admin/settings` | PUT | `Partial<SettingsResource>` (form values, no logos, no Jira) | `ApiResponse<SettingsResource>` |
| `/admin/settings/logo` | POST | `FormData` with `file: File` and `variant: 'light' \| 'dark'` | `ApiResponse<LogoUploadResource>` |
| `/admin/settings/logo/:variant` | DELETE | — | `ApiResponse<SettingsResource>` |
| `/admin/analytics/overview` | GET | — | `ApiResponse<AdminOverviewData>` |
