# Data Model — M26 Holiday & Notification Pages

**Phase:** 1 (Design & Contracts) — output of `/speckit-plan 026`.

This document is the single source of truth for the **frontend** data shapes M26 consumes and the **client-only** types that don't exist in `@hrm/types` (URL-syncable filter state, discriminated unions, query-key factories). All API response shapes mirror M08 + M13 — types come from `@hrm/types/holiday` and `@hrm/types/notification` (no re-declaration in M26).

---

## 1. API resource types (re-exported, not redefined)

```ts
// From @hrm/types/holiday
export type HolidayType = 'public' | 'religious' | 'national' | 'company';

export interface HolidayDepartmentRef {
  id: string;
  name: string;
}

export interface HolidayResource {
  id: string;
  name: string;
  date: string;          // YYYY-MM-DD
  end_date: string | null;
  description: string | null;
  type: HolidayType;
  is_recurring: boolean;
  is_paid: boolean;
  departments: HolidayDepartmentRef[] | null;  // null = company-wide
  color: string;          // #RRGGBB
  is_active: boolean;
  created_at: string;     // ISO
  updated_at: string;     // ISO
}

// From @hrm/types/notification
export interface NotificationResource {
  id: string;
  title: string;
  body: string;
  type: 'announcement' | 'reminder' | 'alert' | 'system';     // R1 — M13 enum, NOT spec.md's stale enum
  target_type: 'all' | 'department' | 'position' | 'individual';  // R2 — M13 includes `position`; M26 UI omits it
  target_ids: string[];   // empty array when target_type === 'all'
  recipients_count: number;
  sent_by: { id: string; name: string };
  data?: Record<string, string>;  // FCM payload — out of scope for M26
  read_count?: number;            // present when service computed delivery stats
  unread_count?: number;
  created_at: string;
  updated_at: string;
}
```

---

## 2. Form input types (from `@hrm/dto`)

The Zod schemas in `@hrm/dto` are the source of truth for both backend validation and frontend `zodResolver` validation. M26 imports them directly.

### 2.1 Holiday form schemas

```ts
// From @hrm/dto/holiday/create-holiday.schema.ts
export const CreateHolidaySchema = z.object({
  name: z.string().min(1).max(255),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  description: z.string().max(500).optional().nullable(),
  type: z.enum(['public', 'religious', 'national', 'company']),
  is_recurring: z.coerce.boolean(),
  is_paid: z.coerce.boolean().optional().default(true),
  departments: z.array(z.string().uuid()).optional().nullable(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().default('#3B82F6'),
  is_active: z.coerce.boolean().optional().default(true),
})
.refine((d) => d.end_date == null || d.end_date >= d.date, {
  message: 'end_date must be on or after date',
  path: ['end_date'],
})
.refine(
  (d) => !d.is_recurring || d.end_date == null
    || d.end_date.slice(0, 4) === d.date.slice(0, 4),
  {
    message: 'Recurring holidays cannot span across years — end_date must have the same year as date',  // R3
    path: ['end_date'],
  },
);

export type CreateHolidayDto = z.infer<typeof CreateHolidaySchema>;

// UpdateHolidaySchema is the same with all fields optional, same refinements.
```

**Form payload mapping.** RHF default values:

| Form field | Default (create) | Default (edit) | Notes |
|---|---|---|---|
| `name` | `''` | `holiday.name` | required |
| `date` | `''` | `holiday.date` | YYYY-MM-DD |
| `end_date` | `null` | `holiday.end_date` | optional |
| `description` | `''` | `holiday.description ?? ''` | optional, max 500 |
| `type` | `'public'` | `holiday.type` | required enum |
| `is_recurring` | `false` | `holiday.is_recurring` | bool |
| `is_paid` | `true` | `holiday.is_paid` | bool, default true |
| `departments` | `[]` | `holiday.departments?.map(d => d.id) ?? []` | array of UUIDs; **`[]` serialized to `null` (company-wide) on submit** |
| `color` | `'#3B82F6'` | `holiday.color` | hex |
| `is_active` | `true` | `holiday.is_active` | bool, default true |

### 2.2 Notification broadcast schema

```ts
// From @hrm/dto/notification/create-broadcast.schema.ts
export const CreateBroadcastSchema = z.object({
  title: z.string().min(1).max(255),
  body: z.string().min(1),
  type: z.enum(['announcement', 'reminder', 'alert', 'system']).default('announcement'),
  target_type: z.enum(['all', 'department', 'position', 'individual']),  // M26 UI restricts to all/department/individual
  target_ids: z.array(z.string().uuid()).optional(),
  data: z.record(z.string()).optional(),
  send_push: z.boolean().default(true),
}).superRefine((val, ctx) => {
  if (val.target_type !== 'all' && (!val.target_ids || val.target_ids.length === 0)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'target_ids is required when target_type is not "all"',
      path: ['target_ids'],
    });
  }
});

export type CreateBroadcastDto = z.infer<typeof CreateBroadcastSchema>;
```

**Form payload mapping.** RHF default values:

| Form field | Default | Notes |
|---|---|---|
| `title` | `''` | required, max 255 |
| `body` | `''` | required, max 2000 (frontend extra rule beyond schema's `min(1)` — see §4.1) |
| `type` | `'announcement'` | one of M13 enum (R1) |
| `target_type` | `'all'` | UI exposes `all`, `department`, `individual` only (R2) |
| `target_ids` | `[]` | required when target_type !== 'all' |
| `data` | undefined | not exposed in M26 UI |
| `send_push` | `true` | not exposed in M26 UI; sent as schema default |

---

## 3. Frontend-only types (M26-local)

These types do not exist in `@hrm/types`. They are URL-state and form-only shapes. Defined in `apps/web/lib/types/holiday-filters.ts` and `apps/web/lib/types/notification-filters.ts` (or co-located with the hooks; finalize at task time).

### 3.1 `HolidayFilterState`

```ts
export interface HolidayFilterState {
  search: string;
  year: number;                                                  // default: current year
  type: HolidayType | 'all';                                     // R4 — client-side filter
  is_recurring: boolean | undefined;                             // tri-state: undefined = "All"
  department_id: string | undefined;                             // single-select per backend filter
  include_inactive: boolean;                                     // default: false
  page: number;                                                  // default: 1
  per_page: number;                                              // default: 100 (year fits in one request)
}
```

URL serialization: `?year=2026&search=eid&recurring=true&dept=<uuid>&include_inactive=false&page=1&per_page=100`. The `type` filter is **not** in the URL (client-side only — R4).

### 3.2 `NotificationFilterState`

```ts
export interface NotificationFilterState {
  search: string;
  type: NotificationType | 'all';
  target_type: 'all' | 'department' | 'individual' | 'any';      // 'any' = no filter; M26 omits 'position' (R2)
  page: number;
  limit: number;                                                 // default: 15
}

type NotificationType = 'announcement' | 'reminder' | 'alert' | 'system';  // R1
```

URL serialization: `?search=&type=announcement&target=department&page=1&limit=15`. The form's collapsed/expanded state is component-local (not URL).

### 3.3 `BroadcastTargetMode` (discriminated union)

The BroadcastForm uses RHF for the form but represents the target selection as a discriminated union internally for type safety. The serialization to `CreateBroadcastDto` happens at submit time.

```ts
export type BroadcastTargetMode =
  | { kind: 'all' }
  | { kind: 'department'; department_ids: string[] }
  | { kind: 'individual'; employee_ids: string[] };

export function serializeTargetMode(mode: BroadcastTargetMode): {
  target_type: 'all' | 'department' | 'individual';
  target_ids: string[];
} {
  switch (mode.kind) {
    case 'all':
      return { target_type: 'all', target_ids: [] };
    case 'department':
      return { target_type: 'department', target_ids: mode.department_ids };
    case 'individual':
      return { target_type: 'individual', target_ids: mode.employee_ids };
  }
}
```

### 3.4 `BroadcastRecipientPreview`

Drives the live preview text under the form.

```ts
export type BroadcastRecipientPreview =
  | { kind: 'all' }
  | { kind: 'department'; total: number; departments: number; isLoading: boolean }
  | { kind: 'individual'; total: number };
```

### 3.5 Computed by `computeBroadcastRecipientPreview`

```ts
export function computeBroadcastRecipientPreview(
  mode: BroadcastTargetMode,
  /** From useRecipientCountForDepartments() — `undefined` while loading any of the parallel queries. */
  deptTotal: number | undefined,
): BroadcastRecipientPreview {
  switch (mode.kind) {
    case 'all':
      return { kind: 'all' };
    case 'department':
      return {
        kind: 'department',
        total: deptTotal ?? 0,
        departments: mode.department_ids.length,
        isLoading: deptTotal === undefined,
      };
    case 'individual':
      return { kind: 'individual', total: mode.employee_ids.length };
  }
}
```

---

## 4. Component-local validation rules

Beyond the Zod schemas, the form layer applies a few UX-only refinements that don't affect the API payload.

### 4.1 BroadcastForm body length cap

The `CreateBroadcastSchema` enforces `body: z.string().min(1)` only — no upper bound. M26's UX clarification ratified a 2000-char cap with character count. Apply via `zod.extend`:

```ts
const ClientBroadcastSchema = CreateBroadcastSchema.innerType().extend({
  body: z.string().min(1).max(2000),
}).superRefine(/* same as upstream */);
```

### 4.2 HolidayForm hex-color preset palette

`color` accepts any `#RRGGBB`. The form offers an 8-swatch preset palette plus a hex input. The 8 presets:

```ts
const COLOR_PRESETS = [
  '#3B82F6',  // blue (default)
  '#22C55E',  // green
  '#EF4444',  // red
  '#F59E0B',  // amber
  '#8B5CF6',  // violet
  '#06B6D4',  // cyan
  '#EC4899',  // pink
  '#64748B',  // slate
] as const;
```

User-typed hex values outside the preset list are accepted (any valid `#RRGGBB`).

### 4.3 HolidayForm `departments` empty → null

The form holds `departments: string[]` (always an array). On submit, the API client maps `[]` → `null`:

```ts
const payload = {
  ...formValues,
  departments: formValues.departments.length === 0 ? null : formValues.departments,
};
```

This satisfies the spec acceptance criterion: "Departments multi-select submits `departments: string[]` when at least one is chosen, and `departments: null` (company-wide) when empty."

---

## 5. Query key factories

### 5.1 `holidayKeys`

```ts
export const holidayKeys = {
  all: ['holidays'] as const,
  lists: () => [...holidayKeys.all, 'list'] as const,
  list: (filters: HolidayFilterState) => [...holidayKeys.lists(), filters] as const,
  details: () => [...holidayKeys.all, 'detail'] as const,
  detail: (id: string) => [...holidayKeys.details(), id] as const,
};
```

**Invalidation rules:**
- `useCreateHoliday` → invalidate `holidayKeys.lists()`.
- `useUpdateHoliday(id)` → invalidate `holidayKeys.lists()` AND `holidayKeys.detail(id)`.
- `useDeleteHoliday` → invalidate `holidayKeys.lists()`.

### 5.2 `notificationKeys`

```ts
export const notificationKeys = {
  all: ['notifications'] as const,
  lists: () => [...notificationKeys.all, 'list'] as const,
  list: (filters: NotificationFilterState) => [...notificationKeys.lists(), filters] as const,
  details: () => [...notificationKeys.all, 'detail'] as const,
  detail: (id: string) => [...notificationKeys.details(), id] as const,
  recipientPreview: (deptIds: string[]) =>
    [...notificationKeys.all, 'preview', [...deptIds].sort()] as const,
};
```

**Invalidation rules:**
- `useBroadcastNotification` → invalidate `notificationKeys.lists()`. Recipient preview cache is left intact (counts may be stale by < 5 min, acceptable per `staleTime`).

### 5.3 Employee count by department (for recipient preview)

```ts
// Co-located in useNotifications.ts — referenced from R10
export const employeeCountByDeptKey = (deptId: string) =>
  ['employees', 'count-by-dept', deptId] as const;
```

Cache shared across all callers (currently only `useRecipientCountForDepartments`). `staleTime: 5 * 60 * 1000` (5 minutes — count drifts slowly).

---

## 6. Notification card target-detail hydration

The expanded panel displays target detail (department names or employee names). The API returns only UUIDs. Hydration uses already-cached lists:

```ts
function getTargetDetail(
  notification: NotificationResource,
  departments: { id: string; name: string }[],
  employees: { id: string; name: string; employee_id: string }[],
): { kind: 'all' | 'department' | 'individual' | 'unknown'; names: string[]; total: number } {
  switch (notification.target_type) {
    case 'all':
      return { kind: 'all', names: [], total: notification.recipients_count };
    case 'department': {
      const lookup = new Map(departments.map((d) => [d.id, d.name]));
      const names = notification.target_ids.map((id) => lookup.get(id)).filter(Boolean) as string[];
      return { kind: 'department', names, total: notification.recipients_count };
    }
    case 'individual': {
      const lookup = new Map(employees.map((e) => [e.id, e.name]));
      const names = notification.target_ids.map((id) => lookup.get(id)).filter(Boolean) as string[];
      return { kind: 'individual', names, total: notification.recipients_count };
    }
    default:
      // R2 — `position` shows up only for legacy data
      return { kind: 'unknown', names: [], total: notification.recipients_count };
  }
}
```

Display rule: cap at 10 names; render as comma-separated list with `+N more` chip when overflow. If `kind === 'unknown'`, show "(unknown target)".

---

## 7. Validation error mapping (422 → RHF)

When a mutation returns a 422 with `{ errors: { field: ["msg1"] } }`, the hook maps each entry to RHF's `setError`:

```ts
import { ApiError } from '@/lib/api/client';

if (err instanceof ApiError && err.status === 422 && err.body?.errors) {
  for (const [field, messages] of Object.entries(err.body.errors)) {
    form.setError(field as keyof FormValues, { message: (messages as string[])[0] });
  }
  return;
}
```

For `HolidayForm`, expected 422 fields: `name`, `date`, `end_date`, `description`, `type`, `is_recurring`, `is_paid`, `departments`, `color`, `is_active`. The R3 cross-year refinement returns `path: ['end_date']`.

For `BroadcastForm`, expected 422 fields: `title`, `body`, `type`, `target_type`, `target_ids`. The cross-field "target_ids required when target_type !== 'all'" maps to `target_ids`.

---

**Phase 1 data model complete.** No new shared types added to `@hrm/types`. All M26-local types live under `apps/web/lib/types/` (or co-located with their hook). The contracts in `contracts/` reference these types by name.
