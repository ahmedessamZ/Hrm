# Quickstart — M030 Portal Requests & Balance

## Integration Scenarios

### Scenario 1: View request list

1. Employee navigates to `/portal/requests`.
2. `MyRequestsList` renders; `usePortalMyRequests({ per_page: 20 })` fires.
3. `GET /api/v1/employee/requests?per_page=20` returns `PaginatedResponse<RequestListItem>`.
4. Each item renders as a `RequestCard` with status badge.
5. Employee taps a status tab → `status` query param updates → list refetches with filter.

### Scenario 2: Submit a vacation request

1. Employee taps "New Request" → `/portal/requests/new`.
2. `RequestWizard` mounts; `usePortalVacationTypes()`, `usePortalAttendanceTypes()`, `usePortalMyBalance()` fire in parallel.
3. Step 0: Employee selects "Vacation" → advances to Step 1.
4. Step 1: Vacation type cards render with balance data. Employee selects a type.
5. Step 2: Date range inputs + `VacationRegulationCard` render. Card reads pre-fetched balance (no extra fetch). Employee sets dates.
6. Step 3: Reason textarea + file picker. Employee writes reason, optionally attaches a file.
7. On submit: `portalCreateRequest(dto, files)` sends `POST /api/v1/employee/requests` as `multipart/form-data`.
8. On success: toast "Request submitted successfully" + redirect to `/portal/requests`.

### Scenario 3: Cancel a pending request

1. Employee sees a pending request card in `MyRequestsList`.
2. Taps "Cancel" button on the card.
3. Confirmation dialog appears.
4. On confirm: `usePortalCancelRequest()` fires with optimistic update — request status changes to `cancelled` immediately in the list.
5. API call `PUT /api/v1/employee/requests/:id/cancel` completes.
6. On error: list reverts to previous state; toast error shown.

### Scenario 4: View request detail

1. Employee taps a request card → navigates to `/portal/requests/[id]`.
2. `RequestDetail` mounts; `usePortalMyRequest(id)` fires.
3. `GET /api/v1/employee/requests/:id` returns `RequestDetailItem`.
4. Detail shows: type name, status badge, dates/times, reason, reviewer info (if reviewed).
5. If status is `pending`: "Cancel Request" button visible → tapping opens confirm dialog.

### Scenario 5: View leave balance

1. Employee navigates to `/portal/balance`.
2. `BalancePage` mounts; `usePortalMyBalance()` and `usePortalAttendanceTypes()` fire.
3. Vacation balances render as `BalanceTile` cards (total/used/pending/available + progress bar).
4. Attendance types with `has_limit: true` render usage tiles (monthly requests, monthly hours).
