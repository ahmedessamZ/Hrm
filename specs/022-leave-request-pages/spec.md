# M22 — Leave & Request Pages

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M19, M07
**Required by:** _(none)_

---

## Clarifications

### Session 2026-04-30

- Q: What status does an escalated request carry, and how is it displayed in the table? → A: Status stays `"pending"`. Escalated requests appear under the Pending tab. The Actions column shows "Escalated to {name}" text with no approve/reject/escalate buttons (original admin loses action control after escalation).

---

## Spec

The leave and request management pages for the HR Dashboard. HR admins can view all employee requests (vacation, permission, WFH, business trip, etc.) in a filterable table with tab-based status filtering and count badges. Admins can approve, reject (with required notes), or escalate requests inline via confirmation dialogs. Additionally, this module includes CRUD management pages for vacation types (annual leave, sick leave, etc.) and attendance types (permission, WFH, business trip, etc.) — both managed via dialog forms, not separate pages.

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO tenant_id, NO feature flags. Auth uses JWT httpOnly cookies (`hrm_access_token`, `hrm_refresh_token`). The backend is NestJS at `/api/v1/`.

---

## Scope (In/Out)

### In scope

- Requests table page with tab filters (All / Pending / Approved / Rejected) showing count badges
- Approve action with simple confirmation dialog
- Reject action with required admin notes (minimum 10 characters)
- Escalate action with manager selection dropdown
- Request detail view (inline expandable or side panel)
- Vacation type management page with dialog-based CRUD (name, balance, unlock_months, notice_days, is_active)
- Attendance type management page with dialog-based CRUD (name, is_active)
- API client functions for request, vacation type, and attendance type endpoints
- TanStack Query hooks for all queries and mutations with cache invalidation

### Out of scope

- Backend API endpoints (built in M07)
- Employee portal request submission (M30)
- Leave balance calculation logic (backend responsibility)
- Holiday overlap detection (backend responsibility)
- Calendar view of requests (future enhancement)

---

## Routes

| Route | Page | Description |
|---|---|---|
| `/[locale]/requests` | Requests List | Tab-filtered table with inline approve/reject/escalate actions |
| `/[locale]/requests/vacation-types` | Vacation Types | CRUD table with dialog forms |
| `/[locale]/requests/attendance-types` | Attendance Types | CRUD table with dialog forms |

---

## Key Components

### RequestsTabFilter (`components/dashboard/requests/RequestsTabFilter.tsx`)

Tab bar above the requests table for status filtering.

**Props:**
- `activeTab: 'all' | 'pending' | 'approved' | 'rejected'`
- `onTabChange: (tab: string) => void`
- `counts: { all: number; pending: number; approved: number; rejected: number }`

**Behavior:**
- 4 tabs: All, Pending, Approved, Rejected
- Each tab displays a count badge (e.g., "Pending (5)")
- Active tab is visually highlighted
- Switching tabs updates the URL search param `?status=` and triggers a re-fetch

**shadcn/ui used:** `Tabs`, `TabsList`, `TabsTrigger`, `Badge`

### RequestsTable (`components/dashboard/requests/RequestsTable.tsx`)

TanStack Table displaying leave/attendance requests with inline actions.

**Columns:**
- Employee (name + avatar, clickable → employee detail)
- Request Type (vacation type name or attendance type name)
- Date Range (start_date — end_date, formatted)
- Days (count)
- Reason (truncated to 50 chars with tooltip for full text)
- Status (`StatusBadge`: pending=amber, approved=green, rejected=red)
- Created At (relative time, e.g., "2 days ago")
- Actions (conditional on status)

**Actions column logic:**
- **Pending (not escalated) requests:** Approve button (green outline), Reject button (red outline), Escalate button (default outline) — each opens corresponding dialog
- **Pending (escalated) requests:** "Escalated to {name}" text, no action buttons — original admin loses control after escalation; `status` remains `"pending"` and the row appears in the Pending tab
- **Approved requests:** "Approved by {name}" text, no actions
- **Rejected requests:** "Rejected" text with hover tooltip showing admin notes

**Toolbar:**
- `SearchInput` — search by employee name
- Date range filter (optional)
- Request type filter — `Select` dropdown (All, Vacation types..., Attendance types...)

**Behavior:**
- Server-side pagination
- Sortable columns: Employee Name, Created At, Date Range
- Empty state per tab ("No pending requests", "No approved requests", etc.)

**shadcn/ui used:** `Table`, `TableHeader`, `TableRow`, `TableHead`, `TableBody`, `TableCell`, `Button`, `Badge`, `Avatar`, `AvatarFallback`, `Tooltip`, `TooltipTrigger`, `TooltipContent`, `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`

### ApproveRejectDialog (`components/dashboard/requests/ApproveRejectDialog.tsx`)

Multi-mode confirmation dialog for request actions.

**Props:**
- `open: boolean`
- `onOpenChange: (open: boolean) => void`
- `mode: 'approve' | 'reject' | 'escalate'`
- `request: LeaveRequest` — the request being acted on
- `onConfirm: (data?: { notes?: string; manager_id?: string }) => void`
- `isLoading?: boolean`

**Approve mode:**
- Title: "Approve Request"
- Body: request summary (employee name, type, date range, days count)
- Confirm button: "Approve" (green)
- No additional fields

**Reject mode:**
- Title: "Reject Request"
- Body: request summary + required admin notes textarea
- Textarea placeholder: "Provide a reason for rejection..."
- Validation: minimum 10 characters, shown inline
- Confirm button: "Reject" (red/destructive)

**Escalate mode:**
- Title: "Escalate Request"
- Body: request summary + manager select dropdown
- Manager select: searchable dropdown populated from `/api/v1/admin/employees?role=manager` or similar
- Confirm button: "Escalate" (default)

**shadcn/ui used:** `AlertDialog`, `AlertDialogContent`, `AlertDialogHeader`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogFooter`, `AlertDialogAction`, `AlertDialogCancel`, `Textarea`, `Label`, `Select`, `SelectTrigger`, `SelectContent`, `SelectItem`, `Command`, `CommandInput`, `CommandList`, `CommandItem`

### VacationTypeTable (`components/dashboard/requests/VacationTypeTable.tsx`)

CRUD table for managing vacation types (Annual Leave, Sick Leave, etc.).

**Columns:**
- Name
- Balance (days)
- Unlock After (months) — how many months after joining before this leave type unlocks
- Notice Period (days) — minimum days in advance to request
- Status (`StatusBadge`: active=green, inactive=gray)
- Actions (Edit, Delete)

**Toolbar:**
- "Add Vacation Type" button → opens `VacationTypeForm` in a dialog

**shadcn/ui used:** `Table`, `TableHeader`, `TableRow`, `TableHead`, `TableBody`, `TableCell`, `Button`, `Badge`, `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`

### VacationTypeForm (`components/dashboard/requests/VacationTypeForm.tsx`)

Dialog form for creating and editing vacation types.

**Props:**
- `open: boolean`
- `onOpenChange: (open: boolean) => void`
- `defaultValues?: Partial<VacationTypeFormData>` — prefill for edit
- `onSubmit: (data: VacationTypeFormData) => void`
- `isLoading?: boolean`

**Fields (React Hook Form + Zod):**
- Name (text input, required, min 2 chars, max 100 chars)
- Balance (number input, required, min 0, max 365)
- Unlock After Months (number input, required, min 0, max 24)
- Notice Days (number input, required, min 0, max 90)
- Is Active (switch toggle, default true)

**shadcn/ui used:** `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogFooter`, `Input`, `Label`, `Button`, `Switch`

### AttendanceTypeTable (`components/dashboard/requests/AttendanceTypeTable.tsx`)

CRUD table for managing attendance types (Permission, WFH, Business Trip, etc.).

**Columns:**
- Name
- Status (`StatusBadge`: active=green, inactive=gray)
- Actions (Edit, Delete)

**Toolbar:**
- "Add Attendance Type" button → opens `AttendanceTypeForm` in a dialog

### AttendanceTypeForm (`components/dashboard/requests/AttendanceTypeForm.tsx`)

Dialog form for creating and editing attendance types.

**Fields (React Hook Form + Zod):**
- Name (text input, required, min 2 chars, max 100 chars)
- Is Active (switch toggle, default true)

Same dialog pattern as `VacationTypeForm`.

**shadcn/ui used:** `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogFooter`, `Input`, `Label`, `Button`, `Switch`

---

## API Consumption (endpoints used)

| Method | Endpoint | Used by | Description |
|---|---|---|---|
| `GET` | `/api/v1/admin/requests` | `useRequests` | List with pagination, filter (`?status=`, `?type=`, `?search=`, `?date_from=`, `?date_to=`), sort |
| `GET` | `/api/v1/admin/requests/:id` | `useRequest` | View request detail |
| `POST` | `/api/v1/admin/requests/:id/approve` | `useApproveRequest` | Approve a pending request |
| `POST` | `/api/v1/admin/requests/:id/reject` | `useRejectRequest` | Reject with admin_notes in body |
| `POST` | `/api/v1/admin/requests/:id/escalate` | `useEscalateRequest` | Escalate to another manager (manager_id in body) |
| `GET` | `/api/v1/admin/vacation-types` | `useVacationTypes` | List all vacation types |
| `POST` | `/api/v1/admin/vacation-types` | `useCreateVacationType` | Create vacation type |
| `PUT` | `/api/v1/admin/vacation-types/:id` | `useUpdateVacationType` | Update vacation type |
| `DELETE` | `/api/v1/admin/vacation-types/:id` | `useDeleteVacationType` | Delete vacation type |
| `GET` | `/api/v1/admin/attendance-types` | `useAttendanceTypes` | List all attendance types |
| `POST` | `/api/v1/admin/attendance-types` | `useCreateAttendanceType` | Create attendance type |
| `PUT` | `/api/v1/admin/attendance-types/:id` | `useUpdateAttendanceType` | Update attendance type |
| `DELETE` | `/api/v1/admin/attendance-types/:id` | `useDeleteAttendanceType` | Delete attendance type |

### Expected API Response Shapes

**Request:**
```json
{
  "id": "uuid",
  "employee": { "id": "uuid", "name": "Ahmed Hassan", "employee_id": "EMP-0001", "avatar_url": "..." },
  "type": "vacation",
  "vacation_type": { "id": "uuid", "name": "Annual Leave" },
  "attendance_type": null,
  "start_date": "2025-04-10",
  "end_date": "2025-04-12",
  "days_count": 3,
  "reason": "Family trip",
  "status": "pending",
  "admin_notes": null,
  "approved_by": null,
  "escalated_to": null,
  "created_at": "2025-04-01T10:00:00Z"
}
```

**Vacation Type:**
```json
{
  "id": "uuid",
  "name": "Annual Leave",
  "balance": 21,
  "unlock_after_months": 3,
  "notice_days": 7,
  "is_active": true
}
```

**Attendance Type:**
```json
{
  "id": "uuid",
  "name": "Permission",
  "is_active": true
}
```

---

## Hooks (`lib/hooks/dashboard/useRequests.ts`)

```ts
export function useRequests(filters: RequestFilters) {
  return useQuery({
    queryKey: ['requests', filters],
    queryFn: () => requestsApi.list(filters),
  })
}

export function useApproveRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => requestsApi.approve(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests'] }),
  })
}

export function useRejectRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      requestsApi.reject(id, notes),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests'] }),
  })
}

export function useEscalateRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, managerId }: { id: string; managerId: string }) =>
      requestsApi.escalate(id, managerId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests'] }),
  })
}

export function useVacationTypes() {
  return useQuery({
    queryKey: ['vacation-types'],
    queryFn: () => vacationTypesApi.list(),
  })
}

export function useCreateVacationType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: vacationTypesApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vacation-types'] }),
  })
}

export function useUpdateVacationType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateVacationTypePayload }) =>
      vacationTypesApi.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vacation-types'] }),
  })
}

export function useDeleteVacationType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: vacationTypesApi.delete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vacation-types'] }),
  })
}

export function useAttendanceTypes() {
  return useQuery({
    queryKey: ['attendance-types'],
    queryFn: () => attendanceTypesApi.list(),
  })
}

export function useCreateAttendanceType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: attendanceTypesApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['attendance-types'] }),
  })
}

export function useUpdateAttendanceType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateAttendanceTypePayload }) =>
      attendanceTypesApi.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['attendance-types'] }),
  })
}

export function useDeleteAttendanceType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: attendanceTypesApi.delete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['attendance-types'] }),
  })
}
```

---

## Files to Create

```
app/[locale]/(dashboard)/requests/
├── page.tsx                              # Requests list with tab filters
├── vacation-types/
│   └── page.tsx                          # Vacation type management
└── attendance-types/
    └── page.tsx                          # Attendance type management

components/dashboard/requests/
├── RequestsTabFilter.tsx                 # Tab bar (All/Pending/Approved/Rejected) with counts
├── RequestsTable.tsx                     # Requests table with status badges and actions
├── ApproveRejectDialog.tsx              # Multi-mode dialog (approve/reject/escalate)
├── VacationTypeTable.tsx                # Vacation types CRUD table
├── VacationTypeForm.tsx                 # Create/edit vacation type dialog form
├── AttendanceTypeTable.tsx              # Attendance types CRUD table
└── AttendanceTypeForm.tsx               # Create/edit attendance type dialog form

lib/api/dashboard/requests.ts             # API client functions
lib/hooks/dashboard/useRequests.ts        # TanStack Query hooks
```

---

## Acceptance Criteria

- [ ] Requests page loads with tab bar showing All, Pending, Approved, Rejected tabs
- [ ] Each tab displays a count badge with the correct number of requests in that status
- [ ] Clicking a tab filters the table and updates the URL `?status=` search param
- [ ] Table displays correct columns: Employee, Type, Date Range, Days, Reason, Status, Created At, Actions
- [ ] Pending requests show Approve, Reject, and Escalate action buttons
- [ ] Approved requests show "Approved by {name}" text with no action buttons
- [ ] Rejected requests show admin notes on hover/tooltip
- [ ] Approve action opens confirmation dialog with request summary and "Approve" button
- [ ] Successful approval updates the request status and refreshes the table
- [ ] Reject action opens dialog with required admin notes textarea
- [ ] Reject notes textarea enforces minimum 10 characters with inline validation error
- [ ] Reject confirm button is disabled until notes meet minimum length
- [ ] Successful rejection updates the request status and refreshes the table
- [ ] Escalate action opens dialog with searchable manager select dropdown
- [ ] Successful escalation updates the request and refreshes the table
- [ ] Search by employee name filters the requests table with debounce
- [ ] Pagination controls work with configurable page sizes (10/20/50)
- [ ] Vacation types page displays table with Name, Balance, Unlock After, Notice Days, Status, Actions
- [ ] "Add Vacation Type" opens dialog form with all fields
- [ ] Vacation type form validates: name required, balance 0-365, unlock_months 0-24, notice_days 0-90
- [ ] Edit vacation type dialog is prefilled with existing data
- [ ] Delete vacation type shows `ConfirmDialog` with destructive variant
- [ ] Attendance types page displays table with Name, Status, Actions
- [ ] Attendance type CRUD follows same dialog pattern as vacation types
- [ ] All text comes from `next-intl` translations (en.json and ar.json)
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`, never `ml-`/`mr-`/`pl-`/`pr-`)
- [ ] RTL layout works correctly for Arabic locale
- [ ] Mobile responsive at 375px: table scrolls horizontally, dialogs are full-width

---

## Implementation Notes

- The tab filter status should be stored in URL search params for bookmarkability and back/forward navigation support.
- The `ApproveRejectDialog` is a single component with mode switching rather than three separate dialogs — this reduces duplication.
- For the reject notes validation, use Zod's `min(10)` with a custom error message translated via `next-intl`.
- Vacation type and attendance type tables use the same shared `DataTable` component but with simpler column definitions.
- Dialog forms for vacation/attendance types should reset their form state when opened for a new create action (use `useForm` with `key` prop or `reset()` on open).
- IDs are UUIDs (strings) from the NestJS backend.

---

## Log

| Date | Event | Notes |
|---|---|---|
| 2026-05-12 | Enhancement | Added `leave` nav group to HR dashboard sidebar (`nav-links.ts`) containing `requests`, `vacation_types` (`/requests/vacation-types`), `attendance_types` (`/requests/attendance-types`). Added matching i18n keys `nav.vacation_types`, `nav.attendance_types`, `nav.group.leave` to `en.json` and `ar.json`. |
