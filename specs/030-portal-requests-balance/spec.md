# M30 — Portal Requests & Balance

**Status:** `complete`
**Layer:** frontend
**Depends on:** M28, M07
**Required by:** _(none)_

---

## Spec

The employee portal request management and leave balance pages. Employees can view their submitted requests filtered by status, submit new vacation or attendance requests through a multi-step wizard, and view their leave balance per vacation type. The request wizard guides employees through type selection, date/time details, reason, and confirmation with a live balance impact preview. All data comes from the V1 employee API endpoints built in M07 (Leave & Requests). This is a PaaS module -- no plan gating, no feature flags.

---

## Scope

### In scope
- Request list page with status tab filtering (all, pending, approved, rejected, cancelled)
- RequestCard component for each request in the list
- New request wizard (4 steps: Type, Details, Reason, Confirm)
- Type selection with radio cards showing vacation and attendance type options
- Date range picker for vacation requests, date + time range for attendance requests
- Balance preview showing live impact of the requested dates
- Reason textarea with optional file attachment (max 5MB)
- Confirmation summary before submission
- Leave balance view per vacation type
- Cancel pending request functionality
- API client functions for employee request and balance endpoints
- TanStack Query hooks for data fetching and mutations
- Translation keys for all portal request UI text

### Out of scope
- Backend API endpoints (built in M07)
- HR admin request management (dashboard module)
- Multi-level approval workflow
- Request editing after submission
- Notification on approval/rejection (handled by M13 notifications)
- Leave carryover calculations

---

## Database Tables

_No database tables -- this is a frontend-only module. Consumes employee API from M07._

---

## API Endpoints (Consumed)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/requests` | My requests (filter by status, type) |
| POST | `/api/v1/employee/requests` | Submit new request |
| GET | `/api/v1/employee/requests/:id` | View my request detail |
| PUT | `/api/v1/employee/requests/:id/cancel` | Cancel a pending request |
| GET | `/api/v1/employee/balance` | My leave balance per vacation type |
| GET | `/api/v1/admin/vacation-types` | List vacation types (for type selection) |
| GET | `/api/v1/admin/attendance-types` | List attendance types (for type selection) |

---

## Resource Shapes (Expected from API)

### Request

```json
{
  "id": "uuid",
  "type": "vacation",
  "vacation_type": { "id": "uuid", "name": "Annual Leave", "balance": 21 },
  "attendance_type": null,
  "status": "pending",
  "reason": "Family vacation",
  "rejection_reason": null,
  "start_date": "2025-05-01",
  "end_date": "2025-05-05",
  "request_date": null,
  "start_time": null,
  "end_time": null,
  "total_days": 3,
  "reviewed_by": null,
  "reviewed_at": null,
  "created_at": "2025-04-07T10:00:00Z"
}
```

### Leave Balance

```json
{
  "balances": [
    {
      "vacation_type": { "id": "uuid", "name": "Annual Leave" },
      "total": 21,
      "used": 5,
      "pending": 3,
      "available": 13
    },
    {
      "vacation_type": { "id": "uuid", "name": "Sick Leave" },
      "total": 14,
      "used": 2,
      "pending": 0,
      "available": 12
    }
  ]
}
```

---

## Frontend Pages

| Page | Route | Key Components |
|---|---|---|
| Request List | `app/[locale]/portal/(portal)/requests/page.tsx` | `RequestStatusTabs`, `RequestCard` |
| New Request | `app/[locale]/portal/(portal)/requests/new/page.tsx` | `RequestWizard` |
| Request Detail | `app/[locale]/portal/(portal)/requests/[id]/page.tsx` | `RequestDetail` |

---

## Component Specifications

### RequestStatusTabs.tsx (`components/portal/requests/RequestStatusTabs.tsx`)
- Horizontal tab bar with status filters: All, Pending, Approved, Rejected, Cancelled
- Active tab: accent underline and bold text
- Tab counts: badge showing number of requests per status
- Scrollable on mobile (horizontal overflow)
- Touch targets: minimum 44px height
- Tapping a tab filters the request list

### RequestCard.tsx (`components/portal/requests/RequestCard.tsx`)
- Card displaying a single request summary
- Layout: type icon (left), content (center), status badge (right)
- Type icon: Calendar icon for vacation, Clock icon for attendance
- Content: request type name (e.g., "Annual Leave"), date range or request date, total days
- Status badge: Pending (yellow), Approved (green), Rejected (red), Cancelled (gray)
- Tappable: navigates to request detail page
- Minimum 44px touch target height
- Uses logical CSS: `ps-3 pe-3` for card padding

### RequestWizard.tsx (`components/portal/requests/RequestWizard.tsx`)
- 4-step wizard with progress indicator at top
- Step indicator: numbered circles connected by line, active step filled, completed steps checked
- Navigation: "Back" and "Next" buttons at bottom, "Submit" on final step
- Swipe gesture support between steps on mobile
- Each step renders a dedicated sub-component

### Step1TypeSelect.tsx (`components/portal/requests/Step1TypeSelect.tsx`)
- Two sections: "Vacation" and "Attendance" with radio card groups
- Vacation types fetched from API: radio cards with name and balance preview
  - Each card: type name, total balance, remaining balance, icon
  - Disabled if balance is 0 (with "No balance remaining" label)
- Attendance types fetched from API: radio cards with name
  - Each card: type name, description icon
- Selecting a card enables the "Next" button

### Step2Details.tsx (`components/portal/requests/Step2Details.tsx`)
- For vacation requests:
  - Date range picker (start_date, end_date)
  - `BalancePreview` component showing impact: "3 days requested, 13 days remaining"
  - Validation: end_date >= start_date, dates not in past, not on holidays
- For attendance requests:
  - Single date picker (request_date)
  - Time range: start_time and end_time (time selects)
  - Validation: date not in past, end_time > start_time
- Date pickers respect locale (AR date formatting)

### BalancePreview.tsx (`components/portal/requests/BalancePreview.tsx`)
- Visual bar showing balance impact
- Bar segments: used (gray), pending (yellow), this request (blue), remaining (green)
- Text: "{days} days requested -- {remaining} days will remain"
- Updates live as dates change in Step 2
- Warning state when requested days exceed remaining balance

### Step3Reason.tsx (`components/portal/requests/Step3Reason.tsx`)
- Reason textarea (required, min 10 characters)
- Character count display
- Optional file attachment area:
  - Upload button or drag-drop zone
  - Accepts: pdf, jpg, jpeg, png (max 5MB)
  - File preview with name, size, and remove button
  - Used for doctor notes, travel documents, etc.

### Step4Confirm.tsx (`components/portal/requests/Step4Confirm.tsx`)
- Read-only summary of the entire request:
  - Request type and specific type name
  - Date range or date/time range
  - Total days (for vacation)
  - Balance impact preview
  - Reason text
  - Attached file name (if any)
- Edit links per section (jump back to relevant step)
- "Submit Request" button with loading state
- On success: redirect to request detail page with success toast

### RequestDetail.tsx (`components/portal/requests/RequestDetail.tsx`)
- Full request information display
- Header: type name, status badge (large)
- Details section: dates, times, total days, reason
- Attachment section: download link if file attached
- Review section (if reviewed): reviewer name, review date, rejection reason (if rejected)
- Action: "Cancel Request" button (only visible if status is pending)
- Cancel confirmation dialog before API call

---

## API Client (`lib/api/portal/leaves.ts`)

```ts
import { apiFetch } from '../client'

export const portalRequestsApi = {
  list: (params?: { status?: string; type?: string; page?: number }) =>
    apiFetch<PaginatedResponse<Request>>(`/employee/requests?${qs(params)}`),

  get: (id: string) =>
    apiFetch<DataResponse<Request>>(`/employee/requests/${id}`),

  create: (data: CreateRequestPayload) =>
    apiFetch<DataResponse<Request>>('/employee/requests', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  cancel: (id: string) =>
    apiFetch(`/employee/requests/${id}/cancel`, { method: 'PUT' }),

  balance: () =>
    apiFetch<DataResponse<LeaveBalance>>('/employee/balance'),

  vacationTypes: () =>
    apiFetch<DataResponse<VacationType[]>>('/admin/vacation-types'),

  attendanceTypes: () =>
    apiFetch<DataResponse<AttendanceType[]>>('/admin/attendance-types'),
}
```

---

## Hooks (`lib/hooks/portal/usePortalLeaves.ts`)

```ts
export function useMyRequests(params?: { status?: string; type?: string }) {
  return useQuery({
    queryKey: ['portal', 'requests', params],
    queryFn: () => portalRequestsApi.list(params),
  })
}

export function useMyRequest(id: string) {
  return useQuery({
    queryKey: ['portal', 'requests', id],
    queryFn: () => portalRequestsApi.get(id),
    enabled: !!id,
  })
}

export function useSubmitRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: portalRequestsApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portal', 'requests'] })
      queryClient.invalidateQueries({ queryKey: ['portal', 'balance'] })
    },
  })
}

export function useCancelRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: portalRequestsApi.cancel,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['portal', 'requests'] }),
  })
}

export function useLeaveBalance() {
  return useQuery({
    queryKey: ['portal', 'balance'],
    queryFn: portalRequestsApi.balance,
  })
}

export function useVacationTypes() {
  return useQuery({
    queryKey: ['vacation-types'],
    queryFn: portalRequestsApi.vacationTypes,
  })
}

export function useAttendanceTypes() {
  return useQuery({
    queryKey: ['attendance-types'],
    queryFn: portalRequestsApi.attendanceTypes,
  })
}
```

---

## Translation Keys

```json
{
  "portalRequests": {
    "title": "My Requests",
    "newRequest": "New Request",
    "noRequests": "No requests found",
    "tabs": {
      "all": "All",
      "pending": "Pending",
      "approved": "Approved",
      "rejected": "Rejected",
      "cancelled": "Cancelled"
    },
    "status": {
      "pending": "Pending",
      "approved": "Approved",
      "rejected": "Rejected",
      "cancelled": "Cancelled",
      "escalated": "Escalated"
    },
    "type": {
      "vacation": "Vacation",
      "attendance": "Attendance"
    },
    "card": {
      "totalDays": "{count} days",
      "singleDay": "1 day",
      "dateRange": "{start} - {end}"
    },
    "wizard": {
      "step1": "Type",
      "step2": "Details",
      "step3": "Reason",
      "step4": "Confirm",
      "back": "Back",
      "next": "Next",
      "submit": "Submit Request",
      "submitting": "Submitting..."
    },
    "typeSelect": {
      "vacationTypes": "Vacation Types",
      "attendanceTypes": "Attendance Types",
      "noBalance": "No balance remaining",
      "balance": "{remaining} of {total} days remaining"
    },
    "details": {
      "startDate": "Start Date",
      "endDate": "End Date",
      "requestDate": "Date",
      "startTime": "Start Time",
      "endTime": "End Time",
      "datesInPast": "Dates cannot be in the past",
      "endBeforeStart": "End date must be after start date",
      "onHoliday": "Selected dates include a holiday"
    },
    "balance": {
      "title": "Balance Impact",
      "daysRequested": "{count} days requested",
      "remaining": "{count} days will remain",
      "exceeds": "Exceeds available balance",
      "used": "Used",
      "pending": "Pending",
      "thisRequest": "This Request",
      "available": "Available"
    },
    "reason": {
      "title": "Reason",
      "placeholder": "Describe the reason for your request...",
      "minLength": "Minimum 10 characters",
      "attachment": "Attachment (optional)",
      "attachFile": "Attach File",
      "maxSize": "Max 5MB (PDF, JPG, PNG)",
      "remove": "Remove"
    },
    "confirm": {
      "title": "Review & Submit",
      "requestType": "Request Type",
      "dates": "Dates",
      "duration": "Duration",
      "reason": "Reason",
      "attachment": "Attachment",
      "noAttachment": "None",
      "edit": "Edit"
    },
    "detail": {
      "title": "Request Detail",
      "reviewedBy": "Reviewed by {name}",
      "reviewedAt": "Reviewed on {date}",
      "rejectionReason": "Rejection Reason",
      "cancelRequest": "Cancel Request",
      "cancelConfirm": "Cancel this request? This cannot be undone.",
      "cancelButton": "Yes, Cancel",
      "downloadAttachment": "Download Attachment"
    }
  }
}
```

---

## Files to Create

### Frontend

```
app/[locale]/portal/(portal)/requests/
├── page.tsx                                    # Request list with status tabs
├── new/
│   └── page.tsx                                # New request wizard
└── [id]/
    └── page.tsx                                # Request detail page

components/portal/requests/
├── RequestStatusTabs.tsx                       # Status tab filter bar
├── RequestCard.tsx                             # Individual request card
├── RequestWizard.tsx                           # 4-step wizard wrapper
├── Step1TypeSelect.tsx                         # Type selection step
├── Step2Details.tsx                            # Date/time details step
├── Step3Reason.tsx                             # Reason + attachment step
├── Step4Confirm.tsx                            # Review + submit step
├── BalancePreview.tsx                          # Visual balance impact
└── RequestDetail.tsx                           # Full request detail view

lib/api/portal/leaves.ts                      # Portal request API client
lib/hooks/portal/usePortalLeaves.ts           # TanStack Query hooks
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `components/ui/Card.tsx` | Request cards, wizard step containers |
| `components/ui/Button.tsx` | Navigation buttons, submit, cancel |
| `components/ui/Tabs.tsx` | Status tab bar |
| `components/shared/StatusBadge.tsx` | Request status badges |
| `components/shared/ConfirmDialog.tsx` | Cancel request confirmation |
| `lib/api/client.ts` | Base `apiFetch` function |
| `@hrm/types` | `Request`, `LeaveBalance`, `VacationType`, `AttendanceType` types |

---

## Implementation Steps

1. Create `lib/api/portal/leaves.ts` with all request and balance API functions
2. Create `lib/hooks/portal/usePortalLeaves.ts` with query and mutation hooks
3. Build `RequestStatusTabs.tsx` with horizontal scrollable tabs and counts
4. Build `RequestCard.tsx` with type icon, content, and status badge
5. Build `Step1TypeSelect.tsx` with radio cards for vacation and attendance types
6. Build `Step2Details.tsx` with date range picker and time range inputs
7. Build `BalancePreview.tsx` with visual bar and live calculation
8. Build `Step3Reason.tsx` with textarea and file upload
9. Build `Step4Confirm.tsx` with summary and edit links
10. Build `RequestWizard.tsx` composing all steps with progress indicator
11. Build `RequestDetail.tsx` with full info and cancel action
12. Create request list page composing tabs + cards
13. Create new request page with wizard
14. Create request detail page
15. Add all translation keys to `messages/en.json` and `messages/ar.json`
16. Verify balance preview updates live when dates change
17. Verify touch targets are minimum 44px on all interactive elements
18. Verify RTL layout, logical CSS properties, and responsive behavior

---

## Acceptance Criteria

- [ ] Request list loads and displays requests as cards
- [ ] Status tabs filter requests by status
- [ ] Tab badge counts show correct numbers per status
- [ ] Request cards show type icon, name, date range, and status badge
- [ ] Tapping a card navigates to request detail page
- [ ] "New Request" button navigates to wizard
- [ ] Wizard step indicator shows progress through 4 steps
- [ ] Step 1 shows vacation types with balance and attendance types
- [ ] Types with zero balance are disabled with explanatory label
- [ ] Step 2 shows date range picker for vacation, date + time for attendance
- [ ] Date validation prevents past dates and end before start
- [ ] Balance preview updates live as dates change
- [ ] Balance preview warns when request exceeds remaining balance
- [ ] Step 3 accepts reason text with minimum 10 characters
- [ ] File attachment accepts PDF/JPG/PNG up to 5MB with preview
- [ ] Step 4 shows complete summary with edit links per section
- [ ] Submit creates request and redirects to detail page
- [ ] Request detail shows all information including review status
- [ ] Cancel button only appears for pending requests
- [ ] Cancel confirmation dialog prevents accidental cancellation
- [ ] Leave balance reflects pending and used amounts correctly
- [ ] All touch targets are minimum 44px
- [ ] All text strings come from `next-intl` translations
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`)
- [ ] RTL layout works: wizard steps direction, date formatting, text alignment
- [ ] Mobile responsive: wizard full width, tabs scroll horizontally

---

## Two Request Type Flows

The wizard's **Step 1** has two distinct top-level choices before any type is selected: **"Vacation"** or **"Attendance Adjustment"**. These are rendered as two large radio cards at the very top of Step 1. Selecting one reveals the secondary type list below it.

```
Step 1: Pick request category
  ┌─────────────┐  ┌─────────────────────┐
  │  Vacation   │  │ Attendance Adjustment│
  └─────────────┘  └─────────────────────┘
         ↓ (if Vacation selected)
  [Vacation type cards: Annual Leave, Sick Leave, ...]
         ↓ (if Attendance Adjustment selected)
  [Attendance type cards: Overtime, Late Excuse, ...]
```

The wizard flow adapts from Step 2 onwards depending on which top-level category was chosen. "Back" from Step 2 returns to Step 1 without resetting the chosen category.

---

## Vacation Flow (Detailed)

### Step 1 — Pick Vacation Type

Vacation type cards display:
- Type name (bold)
- Annual balance figure (e.g., "21 days total")
- `isPaid` badge: "Paid" (green) or "Unpaid" (gray)
- Unlock status: if `unlockAfterMonths > 0` and the employee has not yet crossed that tenure threshold, the card is shown with a lock icon and tooltip: `"Unlocks after {n} months of employment"`. The card is **disabled** (not selectable) in this case.
- Remaining balance (from pre-fetched balance data)

Disabled states on a vacation type card:
1. `unlockAfterMonths > 0` and employee tenure < threshold → locked.
2. Remaining balance = 0 → "No balance remaining" label, card disabled.

### Step 2 — Date Range + RegulationCard

- **Date range picker**: start date and end date. Validation: end >= start, no past dates, no holidays.
- **RegulationCard** (see shared component below) shows:
  - Unlock status badge (green "Unlocked" / red "Locked — {reason}").
  - Notice days warning: if `noticeDays > 0`, show inline amber warning `"Must submit at least {n} days in advance"`. If the selected start date violates this (start_date < today + noticeDays), show this warning as a blocking error and disable Next.
  - Monthly limit remaining: shown only if `maxDaysPerMonth` is set on the vacation type. Label: `"{remaining} of {limit} days remaining this month"`.
  - Weekly limit remaining: shown only if `maxDaysPerWeek` is set. Label: `"{remaining} of {limit} days remaining this week"`.
  - Balance tile: four figures in a 2×2 grid — Total / Used / Pending / Available. "Available" is highlighted.

### Step 3 — Reason + Attachments

- Reason textarea (required, min 10 characters).
- File attachments: one or more files, each stored via the M011 `files` table and linked to the request via `request_id` FK after the request is created (see File Attachments section below).

### Step 4 — Review + Submit (Vacation)

Read-only summary: vacation type name, isPaid badge, date range, total days, balance impact, reason, file names.

---

## Attendance Flow (Detailed)

### Step 1 — Pick Attendance Type

Attendance type cards display:
- Type name
- `requiresApproval` indicator: "Requires approval" badge (amber) or "Auto-approved" badge (green).
- Limit status: if `hasLimit` is true and the employee has exhausted any limit (monthly requests or monthly hours), the card shows a red "Limit reached" badge and is **disabled**.

### Step 2 — Date + Time + RegulationCard

- **Date picker**: single date. Validation: not in past.
- **Start time / End time**: two `<Select>` components using 24-hour time with 30-minute intervals (see Time Picker UI section below). Validation: end_time > start_time.
- **RegulationCard** shows (only the applicable rows based on what fields are set):
  - Per-request hours limit (`maxHoursPerRequest`): `"Max {n}h per request"` — if the selected time range exceeds this, disable Next + show inline error `"Exceeds {n}h per-request limit"`.
  - Monthly request count remaining (`maxRequestsPerMonth`): `"{remaining} of {limit} requests remaining this month"`. If remaining = 0: red, disable Next, show inline error `"Monthly request limit reached"`.
  - Monthly hours remaining (`maxHoursPerMonth`): `"{remaining}h of {limit}h remaining this month"`. If remaining = 0: red, disable Next, show inline error `"Monthly hours limit reached"`.

If ANY limit shown in the RegulationCard is exhausted when the step loads, Next is disabled immediately (before the user interacts with the time pickers).

### Step 3 — Reason + Attachments

Same as Vacation Step 3.

### Step 4 — Review + Submit (Attendance)

Read-only summary: attendance type name, requiresApproval badge, date, start/end time, total hours, regulation summary, reason, file names.

---

## RegulationCard Component

**File**: `components/portal/requests/RegulationCard.tsx`

A shared display component (not a form control) that shows constraints for the selected type. Each constraint row has a **color indicator**:

| State | Color | Condition |
|---|---|---|
| OK | Green | > 20% of limit remaining (or no limit / unlocked) |
| Warning | Amber | > 0% but <= 20% of limit remaining |
| Exhausted | Red | 0 remaining, or locked |

Props:
```ts
interface RegulationCardProps {
  unlockStatus?: { locked: boolean; reason?: string }
  noticeDays?: number
  selectedStartDate?: string          // ISO date — used to check notice days
  monthlyDaysLimit?: { limit: number; remaining: number }
  weeklyDaysLimit?: { limit: number; remaining: number }
  perRequestHoursLimit?: number
  selectedHours?: number              // derived from time picker — used to check per-request limit
  monthlyRequestsLimit?: { limit: number; remaining: number }
  monthlyHoursLimit?: { limit: number; remaining: number }
  balanceTile?: {
    total: number
    used: number
    pending: number
    available: number
  }
}
```

The component renders only the rows relevant to non-null props. Translation keys: `portalRequests.regulationCard.*`.

---

## Balance Preview is Client-Side

All balance and usage data is pre-fetched to avoid round-trips during wizard navigation:

- When the employee selects a **vacation type** in Step 1, the hook immediately fetches (or reads from cache) the balance for that type: `useLeaveBalance()` already loads all balances; the wizard simply looks up the selected type's entry.
- When the employee selects an **attendance type** in Step 1, the hook fetches usage data for that type for the current month. This is a new query: `useAttendanceTypeUsage(typeId)` → `GET /api/v1/employee/attendance-types/:id/usage?period=month`.
- Both queries are pre-fetched during Step 1 so Step 2 renders without loading spinners.
- The `RegulationCard` reads from already-loaded data and updates reactively as the user adjusts dates/times; no additional API calls are made during Step 2.

---

## Wizard State Management

- A **single `react-hook-form` instance** wraps the entire wizard. All step fields are registered on the same form.
- Navigating Back does NOT reset form state — previously entered values are preserved.
- On final Submit: the form is submitted as a whole; if the API returns a validation error, the wizard scrolls to the relevant step and highlights the erroring field.
- `FormProvider` wraps `RequestWizard`; each step sub-component uses `useFormContext()`.

---

## Time Picker UI

Start time and end time selectors use a `<Select>` (shadcn/ui) populated with 30-minute interval options in 24-hour format:

```
00:00, 00:30, 01:00, 01:30, ..., 23:00, 23:30
```

Total: 48 options. Display labels use the 24-hour format regardless of locale (HH:MM). The select is scrollable with a max-height so it does not overflow on mobile.

File: `components/portal/requests/TimeSelect.tsx` — a thin wrapper around shadcn `<Select>` that generates the 48 options.

---

## File Attachments

- Files are uploaded to the M011 `files` table.
- During the wizard, files are **staged** (uploaded immediately when selected so the user sees upload progress). Each staged file gets a `file_id` from the upload response.
- On final Submit, the `file_ids` array is included in the `POST /employee/requests` payload.
- The backend links the files to the created request via a `request_id` FK on the `files` table (or a join table, depending on M011 schema).
- Client-side validation before upload: MIME type must be `image/jpeg`, `image/png`, or `application/pdf`; file size must be <= 5MB. Invalid files are rejected with an inline error; they are never sent to the server.
- Maximum 5 files per request.
- Removing a staged file before submission calls `DELETE /api/v1/employee/files/:id` to clean up.

---

## Cancel Request — Optimistic Update

When the employee taps "Cancel" on a pending request from the request list:

1. Confirmation dialog shown first.
2. On confirm: the request is **immediately removed** from the list UI (optimistic update via TanStack Query `onMutate` cache update).
3. API call `PUT /employee/requests/:id/cancel` is made in the background.
4. On API error: the removed item is restored to the list and a toast error is shown.
5. On API success: the cache is invalidated to re-sync (idempotent with the optimistic state).

```ts
// Sketch
useCancelRequest with optimistic:
  onMutate: async (id) => {
    await queryClient.cancelQueries({ queryKey: ['portal', 'requests'] })
    const prev = queryClient.getQueryData(['portal', 'requests', params])
    queryClient.setQueryData(['portal', 'requests', params], (old) =>
      old ? { ...old, data: old.data.filter(r => r.id !== id) } : old
    )
    return { prev }
  },
  onError: (_, __, ctx) => {
    queryClient.setQueryData(['portal', 'requests', params], ctx?.prev)
    // show error toast
  },
  onSettled: () => queryClient.invalidateQueries({ queryKey: ['portal', 'requests'] }),
```

---

## Model Field Reference

### VacationType

| Field | Type | Usage in wizard |
|---|---|---|
| `balance` | `number` | Total annual days — shown on type card and balance tile |
| `maxDaysPerMonth` | `number \| null` | Monthly days limit in RegulationCard |
| `maxDaysPerWeek` | `number \| null` | Weekly days limit in RegulationCard |
| `unlockAfterMonths` | `number` | Lock state on type card; unlock badge in RegulationCard |
| `noticeDays` | `number` | Notice days warning in RegulationCard |
| `isPaid` | `boolean` | "Paid" / "Unpaid" badge on type card |
| `requiresManagerApproval` | `boolean` | Shown in Step 4 review summary |
| `requiresHrApproval` | `boolean` | Shown in Step 4 review summary |

### AttendanceType

| Field | Type | Usage in wizard |
|---|---|---|
| `hasLimit` | `boolean` | Whether any limit fields apply |
| `maxHoursPerMonth` | `number \| null` | Monthly hours limit in RegulationCard |
| `maxRequestsPerMonth` | `number \| null` | Monthly request-count limit in RegulationCard |
| `maxHoursPerRequest` | `number \| null` | Per-request hours limit in RegulationCard |
| `requiresApproval` | `boolean` | Badge on type card; shown in Step 4 summary |

---

## New / Updated Files (from this enhancement)

```
components/portal/requests/
├── RegulationCard.tsx              # Shared constraint display component (NEW)
└── TimeSelect.tsx                  # 24-hour 30-min interval select (NEW)

lib/api/portal/leaves.ts          # Add attendanceTypeUsage() endpoint call
lib/hooks/portal/usePortalLeaves.ts  # Add useAttendanceTypeUsage(typeId) hook
```

### Additional Translation Keys

```json
{
  "portalRequests": {
    "categorySelect": {
      "title": "What type of request?",
      "vacation": "Vacation",
      "attendance": "Attendance Adjustment"
    },
    "typeSelect": {
      "locked": "Locked",
      "unlockAfter": "Unlocks after {n} months",
      "paid": "Paid",
      "unpaid": "Unpaid",
      "requiresApproval": "Requires approval",
      "autoApproved": "Auto-approved",
      "limitReached": "Limit reached"
    },
    "regulationCard": {
      "title": "Regulations",
      "unlocked": "Unlocked",
      "lockedReason": "Locked — {reason}",
      "noticeDaysWarning": "Must submit at least {n} days in advance",
      "noticeDaysError": "Submission deadline has passed (notice: {n} days)",
      "monthlyDaysLimit": "{remaining} of {limit} days remaining this month",
      "weeklyDaysLimit": "{remaining} of {limit} days remaining this week",
      "perRequestHoursLimit": "Max {n}h per request",
      "perRequestHoursError": "Exceeds {n}h per-request limit",
      "monthlyRequestsLimit": "{remaining} of {limit} requests remaining this month",
      "monthlyRequestsError": "Monthly request limit reached",
      "monthlyHoursLimit": "{remaining}h of {limit}h remaining this month",
      "monthlyHoursError": "Monthly hours limit reached",
      "balanceTotal": "Total",
      "balanceUsed": "Used",
      "balancePending": "Pending",
      "balanceAvailable": "Available"
    },
    "fileAttachment": {
      "staging": "Uploading...",
      "staged": "{name} ready",
      "removeFile": "Remove",
      "invalidType": "Only PDF, JPG, PNG allowed",
      "tooLarge": "File exceeds 5MB limit",
      "maxFiles": "Maximum 5 files per request"
    }
  }
}
```

### Additional Acceptance Criteria

- [ ] Step 1 shows two top-level radio cards: "Vacation" and "Attendance Adjustment"
- [ ] Selecting "Vacation" reveals the vacation type list; selecting "Attendance" reveals attendance types
- [ ] Vacation type cards show name, total balance, isPaid badge, and unlock status
- [ ] Locked vacation types are shown as disabled with lock icon and unlock-after tooltip
- [ ] Zero-balance vacation types are shown as disabled with "No balance remaining"
- [ ] Attendance type cards show requiresApproval badge and limit-reached state
- [ ] Exhausted-limit attendance types are disabled with "Limit reached" badge
- [ ] Step 2 (vacation) shows date range picker and RegulationCard
- [ ] RegulationCard notice-days warning blocks Next if selected start violates notice period
- [ ] RegulationCard shows monthly/weekly day limits with color indicators when configured
- [ ] RegulationCard balance tile shows total/used/pending/available
- [ ] Step 2 (attendance) shows single date picker, start/end time selects, and RegulationCard
- [ ] Time selects use 24-hour 30-minute intervals (48 options: 00:00 ... 23:30)
- [ ] RegulationCard disables Next immediately if any attendance limit is already exhausted on step load
- [ ] All RegulationCard rows are green / amber / red based on remaining percentage
- [ ] Balance and usage data is pre-fetched on type selection — Step 2 has no loading spinner
- [ ] File attachments upload immediately on selection; staged with progress indicator
- [ ] Invalid file type or oversized file is rejected client-side before upload
- [ ] Up to 5 files can be attached; 6th triggers "Maximum 5 files" error
- [ ] Removing a staged file calls DELETE on the file endpoint
- [ ] Back button preserves all wizard form state (does not reset)
- [ ] Cancel from request list uses optimistic update — item removed immediately
- [ ] Cancel optimistic update reverts on API error with toast

---

## Log

| Date | Event | Notes |
|---|---|---|
