# M26 — Holiday & Notification Pages

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M19, M08, M13
**Required by:** _(none)_

---

## Spec

The holiday and notification management pages for the HR Dashboard. The holidays page provides a CRUD table for managing company holidays with year filtering, recurring/one-time distinction, and department scoping. The notifications page provides a broadcast history list and a broadcast form for sending notifications to all employees, specific departments, or individual employees. All data comes from the V1 admin API endpoints built in M08 (Holidays) and M13 (Notifications). This is a PaaS module -- no plan gating, no feature flags.

---

## Clarifications

### Session 2026-05-10
- Q: Holiday departments — single-select or multi-select on form/table? → A: Multi-select (matches shipped M08 backend: `Holiday.departments` is a JSONB UUID array; empty/null = company-wide)
- Q: Which extra Holiday fields from M08 should M26 surface? → A: All five — `end_date`, `type` (public/religious/national/company), `is_paid`, `color`, `is_active` — each with a form field; table gains a `Type` column and a "Show inactive" toolbar toggle; inactive rows render muted
- Q: Broadcast target — single department or multi-department selection? → A: Multi-select (chip combobox identical to the individual-employees branch). Submits `target_ids: string[]` of department UUIDs; recipient preview aggregates and de-duplicates members across selected departments
- Q: Notification card "click to expand" — what disclosure pattern? → A: Inline accordion. The card collapses/expands a panel beneath its header (chevron + height transition). Only one card open at a time. Component-local state; no routing, no dialog, no drawer
- Q: Holiday list default sort order? → A: Date ascending, no user-facing sort selector. Matches the shipped M08 backend (`orderBy: [{ date: 'asc' }, { id: 'asc' }]`); within a year, holidays render Jan → Dec
- Q: Notification `type` enum — spec values vs M13 backend? → A: Adopt the M13 enum (`announcement | reminder | alert | system`). Earlier spec text named `general | announcement | request_update | system`; that is stale relative to the shipped `CreateBroadcastSchema` and `NotificationResource`. Form options, list-filter options, and `notifications.type.*` translation keys all use the M13 values. (Surfaced during /speckit-plan as research finding R1.)

---

## Scope

### In scope
- Holiday list page with TanStack Table (year filter, search, recurring badge, type badge, departments column, "Show inactive" toggle)
- Holiday create/edit form dialog (name, date, optional end date, recurring toggle, type select, paid toggle, color picker, active toggle, **multi-select departments** picker — empty = company-wide)
- Holiday delete with confirmation
- Notification broadcast history page (card-based list, not table)
- Broadcast form for creating and sending notifications
- Target type selector (all, departments, individuals) with conditional **multi-select** pickers for both the departments and individual-employees branches
- API client functions for holiday and notification endpoints
- TanStack Query hooks for data fetching and mutations
- Translation keys for all holiday and notification UI text

### Out of scope
- Backend API endpoints (built in M08 and M13)
- Employee Portal notification list (M31 via portal shell)
- Push notification configuration (FCM setup)
- Notification templates
- Scheduled notifications
- Public holiday calendar

---

## Database Tables

_No database tables -- this is a frontend-only module. Consumes API from M08 and M13._

---

## API Endpoints (Consumed)

### Holidays (from M08)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/holidays` | List all holidays (filterable) |
| POST | `/api/v1/admin/holidays` | Create holiday |
| GET | `/api/v1/admin/holidays/:id` | Get holiday detail |
| PUT | `/api/v1/admin/holidays/:id` | Update holiday |
| DELETE | `/api/v1/admin/holidays/:id` | Delete holiday |

### Notifications (from M13)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/notifications` | Broadcast history (paginated) |
| POST | `/api/v1/admin/notifications/broadcast` | Create and send broadcast |
| GET | `/api/v1/admin/notifications/:id` | View broadcast detail with stats |

### Supporting

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/departments` | List departments (for selects) |
| GET | `/api/v1/admin/employees` | List employees (for individual target) |

---

## Resource Shapes (Expected from API)

### Holiday

```json
{
  "id": "uuid",
  "name": "National Day",
  "date": "2025-09-23",
  "end_date": null,
  "description": "National Day celebration",
  "type": "national",
  "is_recurring": true,
  "is_paid": true,
  "departments": null,
  "color": "#3B82F6",
  "is_active": true,
  "created_at": "2024-01-01T00:00:00.000Z",
  "updated_at": "2024-01-01T00:00:00.000Z"
}
```

`end_date` is `null` for single-day holidays; for multi-day holidays it is a date `>= date`. `type` is one of `public | religious | national | company`. `color` is a 7-char hex string used for calendar rendering. `is_active = false` is a soft-deactivate flag; inactive holidays only appear in admin lists when the "Show inactive" toggle is on.

`departments` is `null` when the holiday is company-wide, otherwise an array of hydrated department refs:

```json
"departments": [
  { "id": "uuid", "name": "Engineering" },
  { "id": "uuid", "name": "Design" }
]
```

### Notification (Broadcast)

```json
{
  "id": "uuid",
  "title": "Office Closure Notice",
  "body": "The office will be closed next Monday for maintenance.",
  "type": "announcement",
  "target_type": "all",
  "target_ids": null,
  "recipients_count": 87,
  "sender": { "id": "uuid", "name": "HR Admin" },
  "created_at": "2025-04-01T10:00:00.000Z"
}
```

---

## Frontend Pages

| Page | Route | Key Components |
|---|---|---|
| Holidays | `app/[locale]/(dashboard)/holidays/page.tsx` | `HolidayTable`, `HolidayForm` |
| Notifications | `app/[locale]/(dashboard)/notifications/page.tsx` | `NotificationList`, `BroadcastForm` |

---

## Component Specifications

### HolidayTable.tsx (`components/dashboard/holidays/HolidayTable.tsx`)
- TanStack Table with columns: Name (with leading color dot from `color`), Date, Type, Recurring, Departments, Description, Actions
- Year filter: select dropdown with year options (current year +/- 2 years), default current year
- Search by holiday name (debounced via `SearchInput`)
- Filter by: is_recurring (toggle/select), type (select: All / Public / Religious / National / Company), department_id (single-select; backend matches holidays whose `departments` array contains the chosen UUID OR is null/company-wide), `include_inactive` ("Show inactive" toolbar toggle, sends `?include_inactive=true`)
- Date column: shows `date` when `end_date` is null; otherwise renders a range `date – end_date` (locale-formatted)
- Type column: badge using a deterministic color per type (e.g. public=slate, religious=indigo, national=green, company=amber). Label localized via `holidays.typeOptions.*`
- Recurring column: badge "Recurring" (blue) or "One-time" (gray)
- Departments column: when `departments` is `null` show a "Company-wide" badge; otherwise show department-name chips. Cap at 2 visible chips followed by `+N` pill (tooltip lists the rest)
- Inactive rows (`is_active = false`) render with reduced opacity and an "Inactive" badge after the name; only visible when "Show inactive" is on
- Actions per row: Edit (opens dialog), Delete (confirmation dialog)
- Toolbar: search input, year filter, type filter (**client-side** over the loaded page — `AdminHolidayQuerySchema` has no `type` param; year + recurring + department + include_inactive are server-side), "Show inactive" toggle, "Add Holiday" button
- Default sort: date ascending (Jan → Dec within the selected year). The frontend does **not** expose a sort selector and does not send a `sort` query param — it relies on the backend default (`orderBy: [{ date: 'asc' }, { id: 'asc' }]`)
- Pagination via shared `Pagination` component
- Empty state: shared `EmptyState` with `CalendarDays` icon and `holidays.noHolidays` ("No holidays found") message
- **Mobile (`< 768 px`) renders a separate `HolidayMobileCard` grid** instead of the table. Same data via the same hooks; layout-only variance. Table wrapper uses `hidden md:block`; card wrapper uses `md:hidden`

### HolidayForm.tsx (`components/dashboard/holidays/HolidayForm.tsx`)
- Dialog-based form using shadcn `Dialog`
- React Hook Form with Zod schema validation
- Fields:
  - name: text input (required)
  - date: date picker (required) — labelled "Start date" when end date is set, otherwise "Date"
  - end_date: optional date picker, must be `>= date` (Zod refinement). Empty = single-day holiday
  - description: textarea (optional)
  - type: select (required), options `public | religious | national | company`, default `public`
  - is_recurring: toggle switch with label "Repeats every year"
  - is_paid: toggle switch with label "Paid holiday", default `true`
  - color: color picker (required) — swatch grid of 8 brand-aligned presets plus a hex input. Default `#3B82F6`. Stored as `#RRGGBB`
  - is_active: toggle switch with label "Active", default `true`. When off, the form shows a hint "Inactive holidays are hidden from the employee view"
  - department_ids: **multi-select** chip combobox (optional). Empty selection serializes as `departments: null` (company-wide). Helper text under the field reads "Leave empty for company-wide" when nothing is selected. Submission payload sends `departments: string[] | null`
- Field order in the dialog: name → (date | end_date) row → type → (is_recurring | is_paid) row → color → departments → description → (is_active toggle in a footer row above the action buttons)
- **Recurring + multi-year `end_date` is rejected** by `CreateHolidaySchema`'s cross-field refinement: when `is_recurring=true`, the `end_date` year must equal the `date` year. The form surfaces this inline next to `end_date` via translation key `holidays.form.recurringCrossYearError`. When both `is_recurring=true` and `end_date` is non-null, helper text "Recurring holidays must end in the same year" appears under the `is_recurring` switch
- Used for both create (empty) and edit (prefilled) flows
- Submit triggers `useCreateHoliday` or `useUpdateHoliday` mutation
- On success: closes dialog, invalidates queries, shows success toast

### NotificationList.tsx (`components/dashboard/notifications/NotificationList.tsx`)
- Card-based layout (not a table) displaying broadcast history
- Each card shows: title, body preview (truncated), target type badge, recipients count, sender name (`sent_by.name`), sent date
- Target type badges: All (blue), Department (green), Individual (purple)
- Cards sorted by created_at descending (newest first)
- Filter by: type (select: announcement/reminder/alert/system — M13 enum per clarification 6), target_type (select: all/department/individual; backend supports `position` but M26 omits it per clarification 3)
- Search by title or body content (debounced)
- Cards expand inline via accordion: a chevron in the card header rotates 180° on open and a panel slides down (height + opacity transition, 200ms) showing the full body, the resolved target detail (e.g., "3 departments: Engineering, Design, Product" or list of named individuals — capped at 10 with `+N more`), and a delivery-stats row (`recipients_count`, `read_count`, `unread_count` when available, otherwise hidden). Only one card is open at a time — opening a new card closes the previously open one. Open state lives in component-local React state (`useState<string | null>`) keyed by notification id; not URL-synced
- Pagination via shared `Pagination` component
- Empty state: illustration with "No notifications sent yet"

### BroadcastForm.tsx (`components/dashboard/notifications/BroadcastForm.tsx`)
- Separate section above the notification list (collapsible card)
- React Hook Form with Zod schema validation
- Fields:
  - title: text input (required, max 255 chars)
  - body: textarea (required, max 2000 chars) with character count
  - type: select (announcement, reminder, alert, system) — M13 enum (clarification 6). Default: announcement
  - target_type: radio group with 3 options (All Employees, Specific Departments, Individual Employees)
  - department_ids: **multi-select** chip combobox (shown only when target_type is "department"). Submits as `target_ids: string[]` of department UUIDs. At least one selection required. Same widget pattern as the individual-employees picker
  - employee_ids: **multi-select** employee picker (shown only when target_type is "individual"). Submits as `target_ids: string[]` of employee UUIDs. At least one selection required
- Wire payload to the API as `{ target_type, target_ids }`; when `target_type === 'all'`, `target_ids` is omitted (or `[]`) per the M13 contract
- Character count display for body field
- Preview section before submit showing formatted notification AND a recipient summary (e.g., "Will reach ~42 employees across 3 departments" / "Will reach 5 employees" / "Will reach all employees"). For the department branch, fetch a deduped employee count via the existing employees endpoint filtered by department_ids
- Submit triggers `useBroadcastNotification` mutation
- On success: resets form, invalidates notification list, shows success toast with recipient count

---

## API Client (`lib/api/dashboard/holidays.ts`)

```ts
import { apiFetch } from '../client'

export const holidaysApi = {
  list: (params?: HolidayFilters) =>
    apiFetch<PaginatedResponse<Holiday>>(`/admin/holidays?${qs(params)}`),

  get: (id: string) =>
    apiFetch<DataResponse<Holiday>>(`/admin/holidays/${id}`),

  create: (data: CreateHolidayPayload) =>
    apiFetch<DataResponse<Holiday>>('/admin/holidays', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateHolidayPayload) =>
    apiFetch<DataResponse<Holiday>>(`/admin/holidays/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiFetch(`/admin/holidays/${id}`, { method: 'DELETE' }),
}
```

### `lib/api/dashboard/notifications.ts`

```ts
export const notificationsApi = {
  list: (params?: NotificationFilters) =>
    apiFetch<PaginatedResponse<Notification>>(`/admin/notifications?${qs(params)}`),

  get: (id: string) =>
    apiFetch<DataResponse<Notification>>(`/admin/notifications/${id}`),

  broadcast: (data: BroadcastPayload) =>
    apiFetch<DataResponse<Notification>>('/admin/notifications/broadcast', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
}
```

---

## Hooks (`lib/hooks/dashboard/useHolidays.ts`)

```ts
export function useHolidays(filters?: HolidayFilters) {
  return useQuery({
    queryKey: ['holidays', filters],
    queryFn: () => holidaysApi.list(filters),
  })
}

export function useHoliday(id: string) {
  return useQuery({
    queryKey: ['holidays', id],
    queryFn: () => holidaysApi.get(id),
    enabled: !!id,
  })
}

export function useCreateHoliday() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: holidaysApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['holidays'] }),
  })
}

export function useUpdateHoliday(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateHolidayPayload) => holidaysApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['holidays'] })
      queryClient.invalidateQueries({ queryKey: ['holidays', id] })
    },
  })
}

export function useDeleteHoliday() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: holidaysApi.delete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['holidays'] }),
  })
}
```

### `lib/hooks/dashboard/useNotifications.ts`

```ts
export function useNotifications(filters?: NotificationFilters) {
  return useQuery({
    queryKey: ['notifications', filters],
    queryFn: () => notificationsApi.list(filters),
  })
}

export function useNotification(id: string) {
  return useQuery({
    queryKey: ['notifications', id],
    queryFn: () => notificationsApi.get(id),
    enabled: !!id,
  })
}

export function useBroadcastNotification() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: notificationsApi.broadcast,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
}
```

---

## Translation Keys

```json
{
  "holidays": {
    "title": "Holidays",
    "add": "Add Holiday",
    "search": "Search holidays...",
    "noHolidays": "No holidays found",
    "columns": {
      "name": "Name",
      "date": "Date",
      "type": "Type",
      "recurring": "Recurring",
      "departments": "Departments",
      "description": "Description",
      "actions": "Actions"
    },
    "filters": {
      "year": "Year",
      "recurring": "Recurring",
      "type": "Type",
      "department": "Department",
      "allDepartments": "All Departments",
      "allTypes": "All Types",
      "allRecurring": "All",
      "showInactive": "Show inactive"
    },
    "badges": {
      "recurring": "Recurring",
      "oneTime": "One-time",
      "companyWide": "Company-wide",
      "inactive": "Inactive"
    },
    "typeOptions": {
      "public": "Public",
      "religious": "Religious",
      "national": "National",
      "company": "Company"
    },
    "form": {
      "createTitle": "Add Holiday",
      "editTitle": "Edit Holiday",
      "name": "Holiday Name",
      "date": "Date",
      "startDate": "Start date",
      "endDate": "End date",
      "endDateHint": "Optional — leave empty for a single-day holiday",
      "endDateBeforeStart": "End date must be on or after the start date",
      "description": "Description",
      "descriptionPlaceholder": "Optional description...",
      "type": "Type",
      "isRecurring": "Repeats every year",
      "isPaid": "Paid holiday",
      "color": "Color",
      "colorHint": "Used for calendar rendering",
      "isActive": "Active",
      "isActiveHint": "Inactive holidays are hidden from the employee view",
      "departments": "Departments",
      "departmentsPlaceholder": "Search departments...",
      "departmentsHint": "Leave empty for company-wide"
    },
    "table": {
      "moreDepartments": "+{count}"
    },
    "delete": {
      "title": "Delete Holiday",
      "message": "Delete \"{name}\"? This cannot be undone.",
      "confirm": "Delete"
    }
  },
  "notifications": {
    "title": "Notifications",
    "noNotifications": "No notifications sent yet",
    "search": "Search notifications...",
    "filters": {
      "type": "Type",
      "targetType": "Target",
      "allTypes": "All Types",
      "allTargets": "All Targets"
    },
    "type": {
      "announcement": "Announcement",
      "reminder": "Reminder",
      "alert": "Alert",
      "system": "System"
    },
    "targetType": {
      "all": "All Employees",
      "department": "Department",
      "individual": "Individual"
    },
    "card": {
      "recipients": "{count} recipients",
      "sentBy": "Sent by {name}",
      "sentAt": "Sent {date}",
      "expand": "Show details",
      "collapse": "Hide details",
      "targetSummaryDepartments": "{count} departments",
      "targetSummaryIndividuals": "{count} employees",
      "targetSummaryAll": "All employees",
      "moreTargets": "+{count} more",
      "stats": {
        "read": "Read",
        "unread": "Unread",
        "delivered": "Delivered"
      }
    },
    "broadcast": {
      "title": "Send Notification",
      "collapse": "Collapse",
      "expand": "New Broadcast",
      "notificationTitle": "Title",
      "titlePlaceholder": "Notification title...",
      "body": "Message",
      "bodyPlaceholder": "Write your notification message...",
      "type": "Notification Type",
      "target": "Send To",
      "targetAll": "All Employees",
      "targetDepartment": "Specific Departments",
      "targetIndividual": "Individual Employees",
      "selectDepartments": "Select Departments",
      "selectDepartmentsPlaceholder": "Search departments...",
      "selectDepartmentsRequired": "Select at least one department",
      "selectEmployees": "Select Employees",
      "selectEmployeesPlaceholder": "Search employees...",
      "selectEmployeesRequired": "Select at least one employee",
      "charactersRemaining": "{count} characters remaining",
      "preview": "Preview",
      "recipientsAll": "Will reach all employees",
      "recipientsDepartments": "Will reach ~{count} employees across {departments} departments",
      "recipientsIndividuals": "Will reach {count} employees",
      "send": "Send Notification",
      "sending": "Sending...",
      "success": "Notification sent to {count} recipients"
    }
  }
}
```

---

## Files to Create

### Frontend

```
app/[locale]/(dashboard)/holidays/
└── page.tsx                                    # Holiday list page

app/[locale]/(dashboard)/notifications/
└── page.tsx                                    # Notification history + broadcast

components/dashboard/holidays/
├── HolidayTable.tsx                            # TanStack Table with year filter
└── HolidayForm.tsx                             # Dialog form for create/edit

components/dashboard/notifications/
├── NotificationList.tsx                        # Card-based broadcast history
├── NotificationCard.tsx                        # Individual notification card
└── BroadcastForm.tsx                           # Broadcast creation form

lib/api/dashboard/holidays.ts                   # Holiday API client functions
lib/api/dashboard/notifications.ts              # Notification API client functions
lib/hooks/dashboard/useHolidays.ts              # TanStack Query hooks for holidays
lib/hooks/dashboard/useNotifications.ts         # TanStack Query hooks for notifications
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `components/shared/DataTable.tsx` | Base table wrapper for `HolidayTable` |
| `components/shared/Pagination.tsx` | Pagination controls for both pages |
| `components/shared/SearchInput.tsx` | Debounced search in toolbars |
| `components/shared/StatusBadge.tsx` | Recurring/target type badges |
| `components/shared/ConfirmDialog.tsx` | Delete confirmation for holidays |
| `components/ui/Dialog.tsx` | Dialog wrapper for holiday form |
| `lib/api/client.ts` | Base `apiFetch` function |
| `@hrm/types` | `Holiday`, `Notification` types |

---

## Implementation Steps

1. Create `lib/api/dashboard/holidays.ts` with all holiday API client functions
2. Create `lib/api/dashboard/notifications.ts` with all notification API client functions
3. Create `lib/hooks/dashboard/useHolidays.ts` with query and mutation hooks
4. Create `lib/hooks/dashboard/useNotifications.ts` with query and mutation hooks
5. Build `HolidayTable.tsx` with TanStack Table, year filter, and recurring badges
6. Build `HolidayForm.tsx` dialog with React Hook Form + Zod
7. Build `NotificationCard.tsx` for individual broadcast display
8. Build `NotificationList.tsx` with card layout and filters
9. Build `BroadcastForm.tsx` with conditional target selects and preview
10. Create holiday page composing table + form dialog
11. Create notification page composing list + broadcast form
12. Add all translation keys to `messages/en.json` and `messages/ar.json`
13. Verify conditional field visibility in broadcast form
14. Verify RTL layout, logical CSS properties, and responsive behavior

---

## Acceptance Criteria

- [ ] Holiday list loads with pagination and displays correct data
- [ ] Holidays render in ascending date order (Jan → Dec within the selected year), matching the M08 backend default — no client-side re-sort, no sort UI
- [ ] Year filter defaults to current year and fetches holidays accordingly
- [ ] Search by holiday name filters the list with debounce
- [ ] Type filter narrows the list to a single `HolidayType` value
- [ ] "Show inactive" toggle adds `?include_inactive=true` and renders inactive rows muted with an "Inactive" badge
- [ ] Date column renders a single date when `end_date` is null and a `start – end` range otherwise (locale-formatted)
- [ ] Type column renders a colored badge with the localized type label
- [ ] Each row shows a colored leading dot matching `color`
- [ ] Recurring badge shows "Recurring" (blue) or "One-time" (gray)
- [ ] Departments column shows department-name chips (cap 2, then `+N`) or a "Company-wide" badge when `departments` is null
- [ ] "Add Holiday" opens the create dialog form
- [ ] Holiday form validates required fields (name, date, type, color) with Zod errors
- [ ] End-date picker rejects values earlier than the start date with a Zod refinement error
- [ ] Type select defaults to `public` and persists the chosen enum on save
- [ ] Paid toggle defaults to true and persists on save
- [ ] Color picker (preset swatches + hex input) validates a `#RRGGBB` value and defaults to `#3B82F6`
- [ ] Active toggle defaults to true; toggling off shows the "hidden from employee view" hint
- [ ] Recurring toggle works and persists on save
- [ ] Departments multi-select submits `departments: string[]` when at least one is chosen, and `departments: null` (company-wide) when empty
- [ ] Editing an existing holiday prefills all selected departments as chips in the multi-select, plus end_date / type / is_paid / color / is_active
- [ ] Edit dialog is prefilled with existing holiday data
- [ ] Delete shows confirmation dialog before executing
- [ ] Notification page shows broadcast history as cards sorted newest first
- [ ] Notification cards display title, body preview, target badge, recipient count
- [ ] Clicking a card toggles an inline accordion panel; chevron rotates 180° and the panel transitions over ~200ms
- [ ] Only one card can be expanded at a time — opening a new card collapses the previously open one
- [ ] Expanded panel shows full body, target detail (resolved department/employee names, capped at 10 with `+N more`), and delivery stats (`read_count` / `unread_count` when present)
- [ ] Broadcast form target radio shows conditional fields (department multi-select or employee multi-select)
- [ ] Departments multi-select appears only when "Specific Departments" is chosen and requires at least one selection
- [ ] Employee multi-select appears only when "Individual Employees" is chosen and requires at least one selection
- [ ] Submitting with `target_type = "department"` sends `target_ids: string[]` containing every selected department UUID
- [ ] Recipient preview text matches the chosen target (`all` / `departments` aggregate count / `individuals` count)
- [ ] Character count displays remaining characters for body field
- [ ] Broadcast submit sends notification and shows success toast with count
- [ ] Notification list refreshes after successful broadcast
- [ ] Broadcast `body` field validates max 2000 characters with live character-count display; submission past 2000 is blocked with an inline error
- [ ] **RBAC gating:** "Add Holiday" / row-level Edit / row-level Delete buttons are hidden for users without `HOLIDAYS_CREATE` / `HOLIDAYS_UPDATE` / `HOLIDAYS_DELETE` (via `usePermission().can(...)`); "New Broadcast" button + the BroadcastForm card are hidden for users without `NOTIFICATIONS_SEND`; sidebar entries `Holidays` / `Notifications` are hidden for users without `HOLIDAYS_VIEW` / `NOTIFICATIONS_VIEW`
- [ ] All text strings come from `next-intl` translations
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`)
- [ ] RTL layout works correctly
- [ ] Mobile responsive at 375px width
- [ ] **Bilingual (Constitution VI):** loading `/ar/holidays` renders every visible string in Arabic (page title, toolbar buttons, table column headers, badge labels, form field labels, helper text, validation errors). Creating a holiday under `Accept-Language: ar` surfaces the success toast in Arabic; inducing a 422 surfaces the field-level error message in Arabic. The same flow under `/en/holidays` renders in English. The `<html dir="rtl">` is set for `ar` and `dir="ltr"` for `en`
- [ ] **Bilingual (Constitution VI):** loading `/ar/notifications` renders the broadcast history cards, target-type badges, recipient-preview text, and broadcast form labels in Arabic with correctly localized number formatting (e.g., recipient counts). Sending a broadcast under `Accept-Language: ar` surfaces the success toast (`notifications.broadcast.success`) in Arabic with the recipient count interpolated. The same flow under `/en/notifications` renders in English

---

## Log

| Date | Event | Notes |
|---|---|---|
