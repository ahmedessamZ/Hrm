# Data Model: M031 — Portal Profile, Documents & Assets

_Frontend-only module. No Prisma migrations. All types consumed from `@hrm/types`._

---

## Consumed Types (from `@hrm/types`)

### EmployeeResource
Used by profile page. Key fields read:

| Field | Type | Displayed in |
|-------|------|-------------|
| `name` | `string` | Read-only work info |
| `email` | `string` | Read-only work info |
| `personal_email` | `string \| null` | Editable form |
| `phone` | `string \| null` | Editable form |
| `address` | `string \| null` | Editable form |
| `emergency_contact_name` | `string \| null` | Editable form |
| `emergency_contact_phone` | `string \| null` | Editable form |
| `department` | `{ id, name } \| null` | Read-only work info |
| `position` | `{ id, name } \| null` | Read-only work info |
| `level` | `string \| null` | Read-only work info |
| `company_date_of_joining` | `string \| null` | Read-only — `formatDate(iso, locale)` |
| `avatar` | `{ url: string } \| null` | AvatarUpload display |

### EmployeeDocumentResource (local — defined in `lib/api/portal/documents.ts`)

```ts
interface EmployeeDocumentResource {
  id: string;
  name: string;
  mime_type: string;
  size: number;
  folder: { id: string; name: string } | null;
  created_at: string;
}
```

Download URL constructed client-side: `${NEXT_PUBLIC_API_URL}/employee/documents/${id}/download`

### EmployeeAssetResource (local — defined in `lib/api/portal/assets.ts`)

```ts
interface EmployeeAssetResource {
  id: string;
  name: string;
  asset_id: string;
  category: string | null;
  condition: 'new_condition' | 'good' | 'fair' | 'poor';
  serial_number: string | null;
  notes: string | null;
  assigned_at: string;
}
```

Condition → badge variant map (used in `PortalAssetList`):
```ts
const CONDITION_VARIANT = {
  new_condition: 'default',   // green
  good: 'outline',            // blue/neutral
  fair: 'secondary',          // yellow/amber
  poor: 'destructive',        // red
}
```

### JiraTaskListItem (from `@hrm/types`)

```ts
interface JiraTaskListItem {
  issue_key: string;
  summary: string;
  status: { name: string; category: 'to_do' | 'in_progress' | 'done' };
  priority: { name: string; icon_url: string | null } | null;
  type: { name: string; icon_url: string | null };
  assignee: { display_name: string; email: string | null } | null;
  due_date: string | null;
  updated_at: string;
}
```

### JiraTaskDetail (from `@hrm/types`, extends JiraTaskListItem)

```ts
interface JiraTaskDetail extends JiraTaskListItem {
  description: string | null;
  description_adf: JiraAdfDocument | null;
  reporter: { display_name: string; email: string | null } | null;
  labels: string[];
  available_transitions: { id: string; name: string }[];
  created_at: string;
}
```

### JiraTaskListMeta (from `@hrm/types`)

```ts
interface JiraTaskListMeta {
  limit: number;
  next_page_token: string | null;
}
```

---

## Form Schemas (Zod — from `@hrm/dto`)

### UpdateProfileSchema
Already exists in `@hrm/dto`. Fields: `phone?`, `personal_email?`, `address?`, `emergency_contact_name?`, `emergency_contact_phone?`.

### ChangePasswordSchema
Already exists in `@hrm/dto`. Fields: `current_password`, `new_password` (min 8), `new_password_confirmation` (must equal `new_password` via `superRefine`).

---

## PublicSettingsResource — Required Addition

```ts
// packages/types/src/setting.ts — add jira_enabled:
interface PublicSettingsResource {
  company_name: string;
  logo_light_url: string | null;
  logo_dark_url: string | null;
  primary_color: string;
  jira_enabled: boolean;   // ← NEW: true when jira_api_token setting is configured
}
```

Backend `getPublic()` addition:
```ts
// apps/api/src/setting/setting.service.ts — expand where clause:
where: { key: { in: ['company_name', 'logo_light', 'logo_dark', 'primary_color', 'jira_api_token'] } }
// Then:
jira_enabled: !!(map.get('jira_api_token'))
```

---

## Portal Nav — Dynamic Jira Item

`portalNavItems.ts` needs a separate exported constant for the optional Jira item:

```ts
export const PORTAL_JIRA_NAV_ITEM = {
  href: '/portal/jira' as const,
  labelKey: 'jira' as const,
  icon: Kanban,
} satisfies PortalNavItem;
```

The portal layout fetches public settings server-side and passes `jiraEnabled` to `PortalShellClient`. The sidebar then conditionally includes the Jira nav item when `jiraEnabled === true`.

---

## State Management

- Profile data: `usePortalProfile()` (TanStack Query) — invalidated on successful update or avatar upload
- Document list: `usePortalMyDocuments()` — `staleTime: 5 min`
- Asset list: `usePortalMyAssets()` — `staleTime: 5 min`
- Jira tasks: `usePortalJiraIssues()` — cursor pagination; accumulate pages in component state
- Jira task detail: `usePortalJiraIssue(issueKey)` — `enabled: !!issueKey`
- Jira transition: `usePortalJiraTransition()` mutation — invalidates `['portal', 'jira', 'tasks']` on success
- Avatar upload error message: local `useState<string | null>` in `AvatarUpload`
- Password show/hide: local `useState<boolean>` per field in `PortalProfileForm`
- Jira drawer open state: local `useState<JiraTaskListItem | null>` — null = closed
