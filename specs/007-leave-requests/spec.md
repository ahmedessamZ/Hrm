# M07 — Leave & Request API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M04, M06
**Required by:** M15, M22, M30

---

## Spec

Leave management covering the full request lifecycle: employees submit leave requests (vacation or attendance-type), HR Admins and/or direct managers review and approve/reject/escalate them. The module manages vacation types with configurable balances (annual, per-month, per-week), unlock periods, notice requirements, and a two-stage approval workflow (direct manager and/or HR) configurable per vacation type. It also manages attendance types (permission, WFH, business trip, etc.). The `requests` table uses a `type` enum (vacation, attendance) and explicit foreign keys (`vacation_type_id`, `attendance_type_id`) instead of polymorphic relations. Per-employee leave balances are calculated dynamically with proration for mid-year joiners.

**Platform context:** This is a PaaS (not SaaS). There is NO multi-tenancy, NO tenant_id, NO feature flags. Auth uses JWT with guards (JwtAuthGuard, AdminGuard, EmployeeGuard, RolesGuard).

---

## Scope

### In scope
- Admin: list all requests with filters (status, type, employee, date range, stage)
- Admin: view request detail (with approval history)
- Admin: approve request at HR stage (sets reviewed_by, reviewed_at)
- Admin: reject request at HR stage (requires rejection_reason)
- Admin: escalate request to another admin (HR stage only)
- Admin: cancel a request on behalf of employee
- Admin: vacation types CRUD, including: annual balance, per-month and per-week caps, unlock rules, notice period, and approval workflow configuration (manager-only / HR-only / both / neither)
- Admin: attendance types CRUD (permission, WFH, business trip, etc.)
- Employee: list own requests (filtered by status, type)
- Employee: submit new request (vacation or attendance type)
- Employee: view own request detail (with approval history)
- Employee: cancel own pending request
- Employee: view leave balance per vacation type
- Employee (acting as direct manager): list pending requests from direct reports awaiting manager review
- Employee (acting as direct manager): list ALL direct reports' requests regardless of stage (for team visibility / coverage planning)
- Employee (acting as direct manager): approve or reject direct reports' requests at manager-review stage
- Request attachments: employees can attach files (images, PDFs) to requests via storage abstraction
- Two-stage approval workflow: per vacation type, requests can require direct-manager approval, HR approval, both (manager first, then HR), or neither (auto-approved on submission)

### Out of scope
- Leave carryover between years (future)
- Leave accrual schedules (future)
- Notification dispatch on approval/rejection (M13)
- Approval chains of more than two stages (e.g., manager → senior manager → HR)
- Delegated approval (manager vacation rerouting)
- Per-request override of the vacation type's approval workflow (the type's config applies uniformly)

---

## Clarifications

### Session 2026-04-20

- Q: Should M07 implement employee-manager review endpoints (managers approving their direct reports' requests), given the spec includes a `reviewer_type` enum referencing both admins and employees? → A: Schema-only — keep `reviewer_type` + polymorphic `reviewed_by` columns for future; only admin review endpoints implemented in M07.
- Q: What is the source of "working days" when calculating `total_days` (excluding weekends/non-working days)? → A: Use the requesting employee's currently-effective `WorkPlan.working_days` from M06 (per-employee schedule with effective dates).
- Q: How are vacation requests that span a year boundary (e.g., Dec 28 → Jan 5) handled for balance deduction? → A: Split pro-rata — compute `days_in_year(Y)` per calendar year in range; each year's segment is deducted from that year's balance; both years must have sufficient available balance on submission.
- Q: How are request attachments uploaded, and can they be added or removed after submission? → A: Multipart in `POST /api/v1/employee/requests` only — files submitted alongside JSON fields in one atomic call; no post-create add/remove endpoints (employees can only cancel, not edit, a submitted request).
- Q: When a request has been escalated to a specific admin, which admin is authorized to approve/reject it? → A: Only the `escalated_to` admin. Other admins receive 403 while `status='escalated'`. No super-admin override is defined in M07.
- Q: Should M07 support a two-stage approval workflow (direct manager + HR), configurable per vacation type? → A: Yes — each vacation type has `requires_manager_approval` and `requires_hr_approval` booleans. Requests auto-determine their workflow on submission. This SUPERSEDES the earlier "schema-only manager review" answer; employee-manager review endpoints are now in scope for M07.
- Q: Beyond the annual `balance`, should vacation types support per-month and per-week day caps (e.g., "10/yr, 3/mo, 1/wk")? → A: Yes — add `max_days_per_month` and `max_days_per_week` (both nullable; null = unlimited for that window). Enforced on submission using ISO week (Monday–Sunday) and calendar month.
- Q: What defines "direct manager" for manager-review authorization? → A: The requester's `Employee.manager_id` (from M04). If a request needs manager approval but the employee has no `manager_id`, the manager stage is skipped and the request advances directly to HR review (if configured) or auto-approves (if not).
- Q: How is manager-review authorization handled when the manager becomes unavailable (deactivated) or changes (employee's `manager_id` updated) while a request is still at `manager_review`? → A: Dynamic resolution — resolve `request.employee.manager_id` at action-time on every approve/reject call. The CURRENT manager is always the authorized reviewer. If `manager_id` points to a deactivated employee (or is null) and HR does not reassign, the request stays at `manager_review` until HR reassigns `manager_id`. No snapshot field, no auto-fallback, no reroute endpoint.
- Q: When HR edits a vacation type's approval flags (`requires_manager_approval` / `requires_hr_approval`) while requests against that type are pending, does the new config apply to in-flight requests? → A: No — snapshot the flags on the `requests` row at submission. Add `workflow_requires_manager_approval` and `workflow_requires_hr_approval` columns (NOT NULL, captured from the vacation type at submission). All subsequent stage transitions read the snapshot, not the live vacation_type. Caps (max_days_per_month/week, balance) are effectively snapshot-at-submission by design (validated once).
- Q: Can admins approve or reject a request while it is at `current_stage='manager_review'`? → A: No — admins can ONLY cancel at `manager_review`. Approve and reject return 422 for admins at that stage. A stuck request is resolved by HR reassigning `manager_id` on the subject employee (the new manager becomes authorized dynamically per Q9). There is no admin override, no takeover endpoint, and no `request_approvals` row is ever written with `stage='manager'` and `reviewer_type='admin'`.
- Q: Can a request be cancelled while `status='escalated'` (by the owning employee or by admins)? → A: Yes — allow both. Employee can cancel their own request at `status='escalated'`. Any admin can cancel at `status='escalated'` (no `escalated_to` restriction applies to cancel). Approve/reject still require the `escalated_to` admin; only cancel is unrestricted.
- Q: Should managers see ALL their direct reports' requests (beyond just those at `manager_review`)? → A: Yes — add `GET /api/v1/employee/team-requests`, returning every request where `subject_employee.manager_id = caller.id`, regardless of stage/status. Read-only; filters supported: `status`, `type`, `stage`, `employee_id`, `date_from`, `date_to`. Write actions remain at the dedicated `to-review` / approve / reject endpoints.

---

## Database Tables

### `requests` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `employee_id` | UUID | FK -> employees.id, NOT NULL |
| `type` | ENUM(vacation, attendance) | NOT NULL |
| `vacation_type_id` | UUID | FK -> vacation_types.id, NULLABLE (set when type=vacation) |
| `attendance_type_id` | UUID | FK -> attendance_types.id, NULLABLE (set when type=attendance) |
| `status` | ENUM(pending, approved, rejected, cancelled, escalated) | NOT NULL, default pending |
| `current_stage` | ENUM(manager_review, hr_review) | NULLABLE — set while `status='pending'` to indicate which approver must act next; null for auto-approved and terminal statuses |
| `workflow_requires_manager_approval` | BOOLEAN | NOT NULL — snapshot of `vacation_type.requires_manager_approval` at submission (vacation) OR false (attendance). Immutable after insert. |
| `workflow_requires_hr_approval` | BOOLEAN | NOT NULL — snapshot of `vacation_type.requires_hr_approval` (vacation) OR `attendance_type.requires_approval` (attendance) at submission. Immutable after insert. |
| `reason` | TEXT | NOT NULL |
| `rejection_reason` | TEXT | NULLABLE |
| `start_date` | DATE | NOT NULL (for vacation requests) |
| `end_date` | DATE | NOT NULL (for vacation requests) |
| `request_date` | DATE | NULLABLE (for attendance-type requests, single day) |
| `start_time` | TIME | NULLABLE (for attendance-type requests) |
| `end_time` | TIME | NULLABLE (for attendance-type requests) |
| `total_days` | DECIMAL(4,1) | NULLABLE (calculated for vacation, excluding holidays) |
| `hours` | DECIMAL(5,2) | NULLABLE (for attendance requests — requested hours) |
| `admin_notes` | TEXT | NULLABLE (general reviewer notes, separate from rejection_reason) |
| `reviewer_type` | ENUM(admin, employee) | NULLABLE — identifies which table `reviewed_by` references; reflects the LATEST/FINAL reviewer (the actor who set status to approved/rejected). Full per-stage history lives in `request_approvals`. |
| `reviewed_by` | UUID | NULLABLE — references admins.id OR employees.id depending on reviewer_type |
| `reviewed_at` | TIMESTAMP | NULLABLE |
| `escalated_to` | UUID | FK -> admins.id, NULLABLE (HR-stage escalation only) |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

**Request attachments:** Files are uploaded via the existing `StorageService` under the collection `request_attachments`, and linked to their owning request through a dedicated `request_attachments` junction table (see § `request_attachments` table below). Multiple attachments per request are supported (max 5 files per request). Accepted formats: images (JPEG, PNG) and PDFs, max 5MB each. Attachments are submitted only at creation time via a multipart `POST /api/v1/employee/requests`; no post-create add/remove endpoint exists.

### `vacation_types` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `name` | VARCHAR(255) | NOT NULL, UNIQUE |
| `balance` | INTEGER | NOT NULL (annual days entitlement) |
| `max_days_per_month` | INTEGER | NULLABLE — per-calendar-month cap on approved+pending days for this type per employee (null = no monthly cap) |
| `max_days_per_week` | INTEGER | NULLABLE — per-ISO-week (Mon–Sun) cap on approved+pending days for this type per employee (null = no weekly cap) |
| `unlock_after_months` | INTEGER | NOT NULL, default 0 |
| `notice_days` | INTEGER | NOT NULL, default 0 |
| `is_paid` | BOOLEAN | NOT NULL, default true |
| `requires_manager_approval` | BOOLEAN | NOT NULL, default false — if true, request enters `manager_review` stage first |
| `requires_hr_approval` | BOOLEAN | NOT NULL, default true — if true, request enters `hr_review` stage (after manager approval, or directly if `requires_manager_approval=false`) |
| `is_active` | BOOLEAN | NOT NULL, default true |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

**Approval workflow matrix** (vacation only):

| `requires_manager_approval` | `requires_hr_approval` | On submit → | After manager approves → | After HR approves → |
|---|---|---|---|---|
| true | true | `status=pending`, `current_stage=manager_review` | `current_stage=hr_review` | `status=approved` |
| true | false | `status=pending`, `current_stage=manager_review` | `status=approved` | — |
| false | true | `status=pending`, `current_stage=hr_review` | — | `status=approved` |
| false | false | `status=approved` immediately (auto-approved) | — | — |

**Constraint**: If both `requires_manager_approval` and `requires_hr_approval` are false, the submission skips validation for approval authority but still enforces balance/limit/overlap checks.

### `attendance_types` (Prisma model)

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `name` | VARCHAR(255) | NOT NULL, UNIQUE |
| `description` | TEXT | NULLABLE |
| `has_limit` | BOOLEAN | NOT NULL, default false |
| `max_hours_per_month` | INTEGER | NULLABLE |
| `max_requests_per_month` | INTEGER | NULLABLE |
| `max_hours_per_request` | DECIMAL(5,2) | NULLABLE |
| `requires_approval` | BOOLEAN | NOT NULL, default false |
| `is_active` | BOOLEAN | NOT NULL, default true |
| `created_at` | TIMESTAMP | NOT NULL, default now() |
| `updated_at` | TIMESTAMP | NOT NULL |

### `request_approvals` (Prisma model — per-stage approval log)

Records every approval, rejection, and escalation action at each stage. Enables a full audit trail separate from the denormalized "latest reviewer" columns on `requests`.

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `request_id` | UUID | FK -> requests.id, NOT NULL, ON DELETE CASCADE |
| `stage` | ENUM(manager, hr) | NOT NULL |
| `action` | ENUM(approved, rejected, escalated) | NOT NULL |
| `reviewer_type` | ENUM(admin, employee) | NOT NULL |
| `reviewer_id` | UUID | NOT NULL — references admins.id if reviewer_type='admin', else employees.id |
| `notes` | TEXT | NULLABLE |
| `rejection_reason` | TEXT | NULLABLE — required when `action='rejected'` |
| `escalated_to` | UUID | FK -> admins.id, NULLABLE — required when `action='escalated'` |
| `created_at` | TIMESTAMP | NOT NULL, default now() |

**Invariants**:
- `stage='manager'` rows MUST have `reviewer_type='employee'`.
- `stage='hr'` rows MUST have `reviewer_type='admin'`.
- `action='escalated'` only valid at `stage='hr'`.
- Attendance-type requests only generate rows with `stage='hr'` (no manager stage).

### `request_attachments` (Prisma model — junction table)

Links uploaded files (owned by the global `File` model / `StorageService`) to their owning request. Replaces the earlier (superseded) design that tried to overload `File` with `entity_type` / `entity_id` columns — those columns do not exist on the shared `File` model and adding them would be an un-owned cross-module edit (Constitution Principle III).

| Column | Type | Constraints |
|---|---|---|
| `id` | UUID | PK, default uuid_generate_v4() |
| `request_id` | UUID | FK -> requests.id, NOT NULL, ON DELETE CASCADE |
| `file_id` | UUID | FK -> files.id, NOT NULL, ON DELETE RESTRICT |
| `created_at` | TIMESTAMP | NOT NULL, default now() |

**Indexes**: `request_id`; UNIQUE `(request_id, file_id)` to prevent duplicate linkage.

**Upload collection:** files are stored via `StorageService.upload(buffer, mime, 'request_attachments', originalName)`. The returned `file.id` is inserted into this junction table. Deleting a request cascades its attachment rows; the underlying `File` rows are retained (ON DELETE RESTRICT on `file_id`) so the storage driver can manage their lifecycle separately.

---

## API Endpoints

### Admin Endpoints (guards: `AdminGuard + PermissionsGuard` (JwtAuthGuard runs globally))

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/requests` | All requests (filter by status, type, employee) |
| GET | `/api/v1/admin/requests/:id` | Request detail |
| PUT | `/api/v1/admin/requests/:id/approve` | Approve request |
| PUT | `/api/v1/admin/requests/:id/reject` | Reject with reason |
| PUT | `/api/v1/admin/requests/:id/escalate` | Escalate to another admin |
| PUT | `/api/v1/admin/requests/:id/cancel` | Cancel request (admin) |
| GET | `/api/v1/admin/vacation-types` | List vacation types |
| POST | `/api/v1/admin/vacation-types` | Create vacation type |
| GET | `/api/v1/admin/vacation-types/:id` | Get vacation type detail |
| PUT | `/api/v1/admin/vacation-types/:id` | Update vacation type |
| DELETE | `/api/v1/admin/vacation-types/:id` | Delete vacation type |
| GET | `/api/v1/admin/attendance-types` | List attendance types |
| POST | `/api/v1/admin/attendance-types` | Create attendance type |
| GET | `/api/v1/admin/attendance-types/:id` | Get attendance type detail |
| PUT | `/api/v1/admin/attendance-types/:id` | Update attendance type |
| DELETE | `/api/v1/admin/attendance-types/:id` | Delete attendance type |

### Employee Endpoints (guards: `EmployeeGuard` (JwtAuthGuard runs globally))

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/requests` | My requests (filter by status, type) |
| POST | `/api/v1/employee/requests` | Submit new request (**multipart/form-data**; accepts optional `attachments[]` file field) |
| GET | `/api/v1/employee/requests/:id` | View my request detail (includes attachments and approval history) |
| PUT | `/api/v1/employee/requests/:id/cancel` | Cancel a pending request (own request only) |
| GET | `/api/v1/employee/balance` | My leave balance per vacation type |

### Employee-as-Manager Endpoints (guards: `EmployeeGuard` (JwtAuthGuard runs globally))

These endpoints are available to any employee, but return 403 / empty list if the caller has no direct reports. Authorization is path-guarded: the request's subject employee must have `manager_id = current_employee.id`, AND the request must currently be at `current_stage='manager_review'`.

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/requests/to-review` | List requests awaiting MY manager review (direct reports only, `current_stage='manager_review'`) with filters (status, type, employee_id, date range) |
| GET | `/api/v1/employee/team-requests` | List ALL direct reports' requests regardless of stage/status (team visibility). Read-only. Filters: `status`, `type`, `stage`, `employee_id`, `date_from`, `date_to`, plus pagination. |
| GET | `/api/v1/employee/requests/:id/detail-as-manager` | View a direct report's request detail (includes attachments and approval history). 403 if subject is not a direct report. |
| PUT | `/api/v1/employee/requests/:id/approve` | Manager-approve a direct report's request at `manager_review` stage. Writes a `request_approvals` row (stage=manager, action=approved). Advances `current_stage` to `hr_review` if `workflow_requires_hr_approval=true`; otherwise sets `status=approved`. |
| PUT | `/api/v1/employee/requests/:id/reject` | Manager-reject at `manager_review` stage; requires `rejection_reason`. Writes a `request_approvals` row (stage=manager, action=rejected). Sets `status=rejected`, `current_stage=null`. |

---

## Query Parameters

### GET `/api/v1/admin/requests`

| Param | Type | Description |
|---|---|---|
| `status` | string | Filter: pending, approved, rejected, cancelled, escalated |
| `stage` | string | Filter: manager_review, hr_review (applied with status=pending to narrow by current approval stage) |
| `type` | string | Filter: vacation, attendance |
| `employee_id` | UUID | Filter by specific employee |
| `department_id` | UUID | Filter by department (via employee's department) |
| `date_from` | string (YYYY-MM-DD) | Start date range (matches start_date or request_date) |
| `date_to` | string (YYYY-MM-DD) | End date range |
| `sort_by` | string | Column to sort (created_at, start_date, status). Default: created_at |
| `sort_order` | string | asc or desc. Default: desc |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 15, max: 100 |

### GET `/api/v1/employee/requests`

| Param | Type | Description |
|---|---|---|
| `status` | string | Filter: pending, approved, rejected, cancelled |
| `type` | string | Filter: vacation, attendance |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 15, max: 100 |

### GET `/api/v1/employee/team-requests`

Returns every request where the subject employee's `manager_id` equals the caller's id (current direct reports only). Returns an empty list if the caller has no direct reports. Pagination defaults match the employee list.

| Param | Type | Description |
|---|---|---|
| `status` | string | Filter: pending, approved, rejected, cancelled, escalated |
| `stage` | string | Filter: manager_review, hr_review (narrows by current pending stage) |
| `type` | string | Filter: vacation, attendance |
| `employee_id` | UUID | Filter to a specific direct report |
| `date_from` | string (YYYY-MM-DD) | Start date range (matches start_date or request_date) |
| `date_to` | string (YYYY-MM-DD) | End date range |
| `sort_by` | string | Column to sort (created_at, start_date, status). Default: created_at |
| `sort_order` | string | asc or desc. Default: desc |
| `page` | number | Page number. Default: 1 |
| `per_page` | number | Items per page. Default: 15, max: 100 |

---

## Resource Shape (JSON examples)

### RequestResource

```json
{
  "id": "uuid",
  "employee": {
    "id": "uuid",
    "name": "Ahmed Essam",
    "employee_id": "EMP-0001",
    "department": { "id": "uuid", "name": "Engineering" }
  },
  "type": "vacation",
  "vacation_type": { "id": "uuid", "name": "Annual Leave" },
  "attendance_type": null,
  "status": "pending",
  "current_stage": "manager_review",
  "reason": "Family trip",
  "rejection_reason": null,
  "start_date": "2025-02-01",
  "end_date": "2025-02-05",
  "request_date": null,
  "start_time": null,
  "end_time": null,
  "total_days": 5,
  "reviewed_by": null,
  "reviewed_at": null,
  "escalated_to": null,
  "attachments": [
    { "id": "uuid", "original_name": "ticket.pdf", "mime_type": "application/pdf", "size": 182433, "url": "https://.../files/uuid" }
  ],
  "approvals": [],
  "created_at": "2025-01-20T10:00:00.000Z",
  "updated_at": "2025-01-20T10:00:00.000Z"
}
```

### RequestResource (attendance type)

```json
{
  "id": "uuid",
  "employee": {
    "id": "uuid",
    "name": "Ahmed Essam",
    "employee_id": "EMP-0001",
    "department": { "id": "uuid", "name": "Engineering" }
  },
  "type": "attendance",
  "vacation_type": null,
  "attendance_type": { "id": "uuid", "name": "Permission" },
  "status": "approved",
  "current_stage": null,
  "reason": "Doctor appointment",
  "rejection_reason": null,
  "start_date": null,
  "end_date": null,
  "request_date": "2025-02-10",
  "start_time": "10:00",
  "end_time": "12:00",
  "total_days": null,
  "reviewed_by": { "id": "uuid", "name": "HR Manager", "type": "admin" },
  "reviewed_at": "2025-02-09T14:00:00.000Z",
  "escalated_to": null,
  "attachments": [],
  "approvals": [
    { "stage": "hr", "action": "approved", "reviewer": { "id": "uuid", "name": "HR Manager", "type": "admin" }, "notes": null, "created_at": "2025-02-09T14:00:00.000Z" }
  ],
  "created_at": "2025-02-08T09:00:00.000Z",
  "updated_at": "2025-02-09T14:00:00.000Z"
}
```

### BalanceResource

```json
{
  "status": true,
  "message": "Leave balance retrieved",
  "data": [
    {
      "vacation_type": { "id": "uuid", "name": "Annual Leave" },
      "total": 21,
      "used": 5,
      "pending": 3,
      "available": 13,
      "unlocked": true
    },
    {
      "vacation_type": { "id": "uuid", "name": "Sick Leave" },
      "total": 10,
      "used": 1,
      "pending": 0,
      "available": 9,
      "unlocked": true
    },
    {
      "vacation_type": { "id": "uuid", "name": "Unpaid Leave" },
      "total": 30,
      "used": 0,
      "pending": 0,
      "available": 0,
      "unlocked": false
    }
  ]
}
```

### VacationTypeResource

```json
{
  "id": "uuid",
  "name": "Annual Leave",
  "balance": 21,
  "max_days_per_month": 3,
  "max_days_per_week": 1,
  "unlock_after_months": 3,
  "notice_days": 3,
  "is_paid": true,
  "requires_manager_approval": true,
  "requires_hr_approval": true,
  "is_active": true,
  "created_at": "2023-01-01T00:00:00.000Z",
  "updated_at": "2023-01-01T00:00:00.000Z"
}
```

### AttendanceTypeResource

```json
{
  "id": "uuid",
  "name": "Permission",
  "description": "Short personal errands during work hours",
  "has_limit": true,
  "max_hours_per_month": 8,
  "max_requests_per_month": 4,
  "max_hours_per_request": "3.00",
  "requires_approval": false,
  "is_active": true,
  "created_at": "2023-01-01T00:00:00.000Z",
  "updated_at": "2023-01-01T00:00:00.000Z"
}
```

---

## Validation Rules

### Employee Submit Vacation Request (CreateVacationRequestDto)

Submitted as `multipart/form-data` on `POST /api/v1/employee/requests`.

| Field | Rules |
|---|---|
| `type` | required, equals: "vacation" |
| `vacation_type_id` | required, isUUID, exists in vacation_types (active only) |
| `reason` | required, string, maxLength: 1000 |
| `start_date` | required, isDate, must be today or after |
| `end_date` | required, isDate, must be >= start_date |
| `attachments[]` | optional, file array, max 5 files, each ≤5MB, MIME: image/jpeg, image/png, application/pdf |

### Employee Submit Attendance Request (CreateAttendanceRequestDto)

Submitted as `multipart/form-data` on `POST /api/v1/employee/requests`.

| Field | Rules |
|---|---|
| `type` | required, equals: "attendance" |
| `attendance_type_id` | required, isUUID, exists in attendance_types (active only) |
| `reason` | required, string, maxLength: 1000 |
| `request_date` | required, isDate, must be today or after |
| `start_time` | required, matches HH:mm format |
| `end_time` | required, matches HH:mm format, must be after start_time |
| `attachments[]` | optional, file array, max 5 files, each ≤5MB, MIME: image/jpeg, image/png, application/pdf |

### Admin Approve Request (ApproveRequestDto)

| Field | Rules |
|---|---|
| `notes` | optional, string, maxLength: 1000 |

### Admin Reject Request (RejectRequestDto)

| Field | Rules |
|---|---|
| `rejection_reason` | required, string, maxLength: 1000 |

### Admin Escalate Request (EscalateRequestDto)

| Field | Rules |
|---|---|
| `escalated_to` | required, isUUID, exists in admins |

### Create Vacation Type (CreateVacationTypeDto)

| Field | Rules |
|---|---|
| `name` | required, string, maxLength: 255, unique |
| `balance` | required, integer, min: 0 |
| `max_days_per_month` | optional, integer, min: 1, ≤ balance (if set); null = no monthly cap |
| `max_days_per_week` | optional, integer, min: 1, ≤ `max_days_per_month` (if both set), ≤ 7; null = no weekly cap |
| `unlock_after_months` | optional, integer, min: 0, default: 0 |
| `notice_days` | optional, integer, min: 0, default: 0 |
| `is_paid` | required, boolean |
| `requires_manager_approval` | optional, boolean, default: false |
| `requires_hr_approval` | optional, boolean, default: true |
| `is_active` | optional, boolean, default: true |

### Update Vacation Type (UpdateVacationTypeDto)

Same as create but all fields optional (PartialType).

### Create Attendance Type (CreateAttendanceTypeDto)

| Field | Rules |
|---|---|
| `name` | required, string, maxLength: 255, unique |
| `description` | optional, string, maxLength: 1000 |
| `has_limit` | optional, boolean, default: false |
| `max_hours_per_month` | optional, integer, min: 1 |
| `max_requests_per_month` | optional, integer, min: 1 |
| `max_hours_per_request` | optional, decimal, min: 0.25 |
| `requires_approval` | optional, boolean, default: false |
| `is_active` | optional, boolean, default: true |

### Update Attendance Type (UpdateAttendanceTypeDto)

Same as create but all fields optional (PartialType).

---

## Business Rules

### Balance Calculation

Balance is always computed per-employee, per-vacation-type, per-calendar-year Y. `GET /api/v1/employee/balance` returns the current calendar year's balance.

```
For each active vacation type, for a given calendar year Y:
  total(Y) = vacation_type.balance
    -> Prorate if employee joined during year Y:
       months_remaining = 12 - joining_month + 1
       total(Y) = floor(vacation_type.balance * months_remaining / 12)
    -> If employee joined before year Y, total(Y) = vacation_type.balance (no proration)
  used(Y) = sum of days_in_year(Y, request) across approved vacation requests of this type for this employee
  pending(Y) = sum of days_in_year(Y, request) across pending vacation requests of this type for this employee
  available(Y) = total(Y) - used(Y) - pending(Y)
  unlocked = months_since_joining >= vacation_type.unlock_after_months
    -> If not unlocked, available(Y) = 0 (cannot use yet)

Where:
  days_in_year(Y, request) =
    count of dates D in [request.start_date, request.end_date] such that
      year(D) == Y AND
      weekday(D) is in employee's currently-effective WorkPlan.working_days (M06) AND
      D is NOT a holiday (M08)

Note: request.total_days (stored on the request row) = sum over all years Y of days_in_year(Y, request).
```

### Request Submission Validation (beyond form rules)

```
1. Balance check (vacation only):
   -> Calculate total_days for the request (working days in range, excluding holidays and non-working-days)
   -> Split the request's working days by calendar year: for each intersected year Y, compute days_in_year(Y)
   -> For each intersected Y, compute available(Y) for this employee and vacation type
   -> If days_in_year(Y) > available(Y) for ANY intersected year, return 422: "Insufficient leave balance for year <Y>"

2. Unlock check (vacation only):
   -> If months_since_joining < vacation_type.unlock_after_months
   -> Return 422: "This leave type unlocks after X months of employment"

3. Notice period check (vacation only):
   -> If vacation_type.notice_days > 0 AND (start_date - today) < notice_days
   -> Return 422: "This leave type requires X days advance notice"

4. Date overlap check:
   -> Query for approved/pending requests where date ranges overlap
   -> For vacation: overlapping start_date/end_date ranges
   -> For attendance: same request_date with overlapping time ranges
   -> If overlap found, return 422: "You already have a request for these dates"

5. Holiday exclusion (vacation only):
   -> Calculate total_days by counting dates in [start_date, end_date] that are BOTH:
      a. present in the employee's currently-effective WorkPlan.working_days (from M06), AND
      b. NOT listed as holidays in the holidays table (from M08)
   -> "Currently-effective work plan" = the plan whose assignment effective_from <= start_date (and effective_to is null or >= start_date)
   -> If total_days = 0 after exclusions, return 422: "Selected dates are all holidays/non-working days"

6. Attendance limit check (attendance only):
   -> If the attendance type has `has_limit = true`:
      a. Count approved attendance requests for this type by this employee in the current month.
         If count >= `max_requests_per_month`, return 422: "Monthly request limit reached for this attendance type"
      b. Sum approved hours for this type by this employee in the current month.
         If (sum + requested hours) > `max_hours_per_month`, return 422: "Monthly hours limit would be exceeded for this attendance type"
      c. If requested hours > `max_hours_per_request`, return 422: "Requested hours exceed the maximum allowed per request"

7. Vacation per-month cap check (vacation only; when `vacation_type.max_days_per_month` is not null):
   -> For each calendar month M intersected by [start_date, end_date]:
      - days_in_month(M, this_request) = working days in the request that fall in month M
      - used_in_month(M) = sum of days-in-month-M from approved+pending vacation requests of this type for this employee
      - If used_in_month(M) + days_in_month(M, this_request) > max_days_per_month,
        return 422: "Monthly limit exceeded for <vacation_type.name> in <YYYY-MM>"

8. Vacation per-week cap check (vacation only; when `vacation_type.max_days_per_week` is not null):
   -> ISO week = Monday–Sunday; use ISO year-week key (e.g., 2026-W15)
   -> For each ISO week W intersected by [start_date, end_date]:
      - days_in_week(W, this_request) = working days in the request that fall in ISO week W
      - used_in_week(W) = sum of days-in-week-W from approved+pending vacation requests of this type for this employee
      - If used_in_week(W) + days_in_week(W, this_request) > max_days_per_week,
        return 422: "Weekly limit exceeded for <vacation_type.name> in week <ISO week>"
```

### Approval Flow

Vacation requests may require a two-stage approval (direct manager, then HR). Attendance requests always use a single HR stage (when `attendance_type.requires_approval=true`) or auto-approve (when false).

```
0. On submission (vacation):
   -> Capture the workflow snapshot on the request row (immutable after insert):
      request.workflow_requires_manager_approval = vacation_type.requires_manager_approval
      request.workflow_requires_hr_approval      = vacation_type.requires_hr_approval
   -> Resolve initial stage from the SNAPSHOT flags AND employee.manager_id:
      effective_requires_manager = request.workflow_requires_manager_approval AND (employee.manager_id IS NOT NULL)
      (if workflow_requires_manager_approval=true but employee has no manager_id, the manager stage is skipped)
      - If effective_requires_manager AND workflow_requires_hr_approval:
        status='pending', current_stage='manager_review'
      - Else if effective_requires_manager AND NOT workflow_requires_hr_approval:
        status='pending', current_stage='manager_review'
      - Else if NOT effective_requires_manager AND workflow_requires_hr_approval:
        status='pending', current_stage='hr_review'
      - Else (neither required, and no manager fallback triggers HR):
        status='approved', current_stage=null, reviewed_by=null, reviewed_at=now() (auto-approval; no request_approvals row)

   On submission (attendance):
      request.workflow_requires_manager_approval = false
      request.workflow_requires_hr_approval      = attendance_type.requires_approval
      - If attendance_type.requires_approval=true:
        status='pending', current_stage='hr_review'
      - Else:
        status='approved', current_stage=null (auto-approval)

   NOTE: All subsequent stage transitions (rules 1–5) reference the request's SNAPSHOT columns (`workflow_requires_manager_approval`, `workflow_requires_hr_approval`), never the live `vacation_type` / `attendance_type` flags. Editing a type's approval flags does not affect in-flight requests.

1. Manager approves (employee-as-manager, at current_stage='manager_review'):
   -> Authorization (resolved DYNAMICALLY at action time): request.employee.manager_id MUST equal acting employee.id AND acting employee MUST be active; else 403
   -> If employee.manager_id changes between submission and review, the NEW manager is the authorized reviewer (no snapshot)
   -> Only if current status='pending' AND current_stage='manager_review'
   -> Writes request_approvals row: stage='manager', action='approved', reviewer_type='employee', reviewer_id=acting employee.id
   -> If request.workflow_requires_hr_approval=true (from snapshot):
      current_stage='hr_review' (status stays 'pending')
   -> Else:
      status='approved', current_stage=null, reviewed_by=acting employee.id, reviewer_type='employee', reviewed_at=now()

2. Manager rejects (employee-as-manager, at current_stage='manager_review'):
   -> Authorization (resolved DYNAMICALLY at action time): request.employee.manager_id MUST equal acting employee.id AND acting employee MUST be active; else 403
   -> If employee.manager_id changes between submission and review, the NEW manager is the authorized reviewer (no snapshot)
   -> Only if current status='pending' AND current_stage='manager_review'
   -> Requires rejection_reason
   -> Writes request_approvals row: stage='manager', action='rejected', reviewer_type='employee', reviewer_id=acting employee.id, rejection_reason
   -> status='rejected', current_stage=null, rejection_reason set on request, reviewed_by=acting employee.id, reviewer_type='employee', reviewed_at=now()

3. HR Admin approves (at current_stage='hr_review' OR status='escalated'):
   -> Only if status='pending' AND current_stage='hr_review', OR status='escalated'
   -> If status='escalated', acting admin.id MUST equal escalated_to; else 403
   -> Writes request_approvals row: stage='hr', action='approved', reviewer_type='admin', reviewer_id=acting admin.id
   -> status='approved', current_stage=null, reviewed_by=acting admin.id, reviewer_type='admin', reviewed_at=now()

4. HR Admin rejects (at current_stage='hr_review' OR status='escalated'):
   -> Only if status='pending' AND current_stage='hr_review', OR status='escalated'
   -> If status='escalated', acting admin.id MUST equal escalated_to; else 403
   -> Requires rejection_reason
   -> Writes request_approvals row: stage='hr', action='rejected', reviewer_type='admin', reviewer_id=acting admin.id, rejection_reason
   -> status='rejected', current_stage=null, rejection_reason set on request, reviewed_by=acting admin.id, reviewer_type='admin', reviewed_at=now()

5. HR Admin escalates (at current_stage='hr_review'):
   -> Only if status='pending' AND current_stage='hr_review'
   -> escalated_to target admin must differ from acting admin.id (422)
   -> Writes request_approvals row: stage='hr', action='escalated', reviewer_type='admin', reviewer_id=acting admin.id, escalated_to
   -> status='escalated', escalated_to set (current_stage stays 'hr_review')

6. Employee cancels (own request):
   -> Only if current status='pending' (any stage) OR status='escalated' — employees cannot cancel approved/rejected/cancelled
   -> status='cancelled', current_stage=null

7. Admin cancels (on behalf of employee):
   -> Can cancel status='pending' (any stage), status='escalated', or status='approved'
   -> For status='escalated': ANY admin can cancel (the escalated_to restriction applies only to approve/reject, not cancel)
   -> status='cancelled', current_stage=null, reviewed_by=acting admin.id, reviewer_type='admin', reviewed_at=now()
```

**Stage visibility rule**: While `status='pending'`, only the caller matching the `current_stage` can act on the request. A manager cannot approve at `hr_review`; an admin cannot approve at `manager_review` (admins may still cancel).

### Type-Specific Constraints

- Vacation requests MUST have: vacation_type_id, start_date, end_date. Must NOT have: attendance_type_id, request_date, start_time, end_time.
- Attendance requests MUST have: attendance_type_id, request_date, start_time, end_time. Must NOT have: vacation_type_id, start_date, end_date.
- Cannot delete a vacation type or attendance type that has pending requests referencing it (return 409).

---

## NestJS Module Structure (file paths)

The M07 implementation is a single NestJS module at `apps/api/src/leave/`. This replaces the earlier three-module sketch. The authoritative layout is in [plan.md § Project Structure](./plan.md); it is summarized below for convenience.

```
apps/api/src/leave/
  leave.module.ts
  leave.controller.ts            # LeaveController — Admin request management (HR stage) + vacation-type + attendance-type CRUD
  leave-employee.controller.ts   # LeaveEmployeeController — Employee self-service (own requests)
  leave-manager.controller.ts    # LeaveManagerController — Employee-as-manager review of direct reports
  request.service.ts             # Submission, list, detail, cancel, attachment persistence
  balance.service.ts             # Balance calculation (annual, per-month, per-ISO-week)
  approval.service.ts            # Approval state machine + request_approvals writes
  vacation-type.service.ts       # Vacation type CRUD
  attendance-type.service.ts     # Attendance type CRUD
  holiday-lookup.service.ts      # Interface + NoOp default (M08 injects concrete later)
  serializers/
    request.serializer.ts
    request-list.serializer.ts
    request-approval.serializer.ts
    balance.serializer.ts
    vacation-type.serializer.ts
    attendance-type.serializer.ts
  tests/
    request.service.spec.ts
    balance.service.spec.ts
    approval.service.spec.ts
    vacation-type.service.spec.ts
    attendance-type.service.spec.ts
    holiday-lookup.service.spec.ts
```

**No repository layer.** Services inject `PrismaService` directly (Constitution Principle IV; CLAUDE.md § Backend Conventions).

**Controller-level and E2E tests are deferred to M32** per Constitution Principle V.

Prisma enums are declared in `apps/api/prisma/schema.prisma` — no separate TypeScript enum files are needed since Prisma generates the types.

### Prisma Schema Addition

```
enum RequestType {
  vacation
  attendance
}

enum RequestStatus {
  pending
  approved
  rejected
  cancelled
  escalated
}

enum RequestStage {
  manager_review
  hr_review
}

enum ReviewerType {
  admin
  employee
}

enum ApprovalStage {
  manager
  hr
}

enum ApprovalAction {
  approved
  rejected
  escalated
}

model Request {
  id                String         @id @db.Uuid
  employeeId        String         @map("employee_id") @db.Uuid
  type              RequestType
  vacationTypeId    String?        @map("vacation_type_id") @db.Uuid
  attendanceTypeId  String?        @map("attendance_type_id") @db.Uuid
  status            RequestStatus  @default(pending)
  currentStage      RequestStage?  @map("current_stage")
  workflowRequiresManagerApproval Boolean @map("workflow_requires_manager_approval")
  workflowRequiresHrApproval      Boolean @map("workflow_requires_hr_approval")
  reason            String         @db.Text
  rejectionReason   String?        @map("rejection_reason") @db.Text
  startDate         DateTime?      @map("start_date") @db.Date
  endDate           DateTime?      @map("end_date") @db.Date
  requestDate       DateTime?      @map("request_date") @db.Date
  startTime         DateTime?      @map("start_time") @db.Time()
  endTime           DateTime?      @map("end_time") @db.Time()
  totalDays         Decimal?       @map("total_days") @db.Decimal(4, 1)
  hours             Decimal?       @db.Decimal(5, 2)
  adminNotes        String?        @map("admin_notes") @db.Text
  reviewerType      ReviewerType?  @map("reviewer_type")
  reviewedBy        String?        @map("reviewed_by") @db.Uuid
  reviewedAt        DateTime?      @map("reviewed_at")
  escalatedTo       String?        @map("escalated_to") @db.Uuid
  createdAt         DateTime       @default(now()) @map("created_at")
  updatedAt         DateTime       @updatedAt @map("updated_at")

  employee       Employee            @relation(fields: [employeeId], references: [id])
  vacationType   VacationType?       @relation(fields: [vacationTypeId], references: [id])
  attendanceType AttendanceType?     @relation(fields: [attendanceTypeId], references: [id])
  escalatedAdmin Admin?              @relation("RequestEscalated", fields: [escalatedTo], references: [id])
  approvals      RequestApproval[]
  attachments    RequestAttachment[]

  @@map("requests")
}

model VacationType {
  id                      String   @id @db.Uuid
  name                    String   @unique @db.VarChar(255)
  balance                 Int
  maxDaysPerMonth         Int?     @map("max_days_per_month")
  maxDaysPerWeek          Int?     @map("max_days_per_week")
  unlockAfterMonths       Int      @default(0) @map("unlock_after_months")
  noticeDays              Int      @default(0) @map("notice_days")
  isPaid                  Boolean  @default(true) @map("is_paid")
  requiresManagerApproval Boolean  @default(false) @map("requires_manager_approval")
  requiresHrApproval      Boolean  @default(true)  @map("requires_hr_approval")
  isActive                Boolean  @default(true)  @map("is_active")
  createdAt               DateTime @default(now()) @map("created_at")
  updatedAt               DateTime @updatedAt      @map("updated_at")

  requests Request[]

  @@map("vacation_types")
}

model RequestApproval {
  id              String         @id @db.Uuid
  requestId       String         @map("request_id") @db.Uuid
  stage           ApprovalStage
  action          ApprovalAction
  reviewerType    ReviewerType   @map("reviewer_type")
  reviewerId      String         @map("reviewer_id") @db.Uuid
  notes           String?        @db.Text
  rejectionReason String?        @map("rejection_reason") @db.Text
  escalatedTo     String?        @map("escalated_to") @db.Uuid
  createdAt       DateTime       @default(now()) @map("created_at")

  request Request @relation(fields: [requestId], references: [id], onDelete: Cascade)

  @@index([requestId])
  @@map("request_approvals")
}

model AttendanceType {
  id                  String   @id @db.Uuid
  name                String   @unique @db.VarChar(255)
  description         String?  @db.Text
  hasLimit            Boolean  @default(false) @map("has_limit")
  maxHoursPerMonth    Int?     @map("max_hours_per_month")
  maxRequestsPerMonth Int?     @map("max_requests_per_month")
  maxHoursPerRequest  Decimal? @map("max_hours_per_request") @db.Decimal(5, 2)
  requiresApproval    Boolean  @default(false) @map("requires_approval")
  isActive            Boolean  @default(true) @map("is_active")
  createdAt           DateTime @default(now()) @map("created_at")
  updatedAt           DateTime @updatedAt @map("updated_at")

  requests Request[]

  @@map("attendance_types")
}

model RequestAttachment {
  id         String   @id @db.Uuid
  requestId  String   @map("request_id") @db.Uuid
  fileId     String   @map("file_id") @db.Uuid
  createdAt  DateTime @default(now()) @map("created_at")

  request Request @relation(fields: [requestId], references: [id], onDelete: Cascade)
  file    File    @relation(fields: [fileId], references: [id], onDelete: Restrict)

  @@index([requestId])
  @@unique([requestId, fileId])
  @@map("request_attachments")
}
```

---

## Acceptance Criteria

- [ ] `GET /api/v1/admin/requests` returns paginated list with filters (status, type, employee_id, department_id, date range)
- [ ] `GET /api/v1/admin/requests` supports sorting by created_at, start_date, status
- [ ] `GET /api/v1/admin/requests/:id` returns full request detail with employee, vacation_type/attendance_type, reviewer info
- [ ] `PUT /api/v1/admin/requests/:id/approve` sets status to approved, records reviewed_by and reviewed_at
- [ ] `PUT /api/v1/admin/requests/:id/approve` returns 422 if request is not pending or escalated
- [ ] `PUT /api/v1/admin/requests/:id/reject` requires rejection_reason; sets status to rejected
- [ ] `PUT /api/v1/admin/requests/:id/reject` returns 422 if request is not pending or escalated
- [ ] `PUT /api/v1/admin/requests/:id/escalate` sets escalated_to and status to escalated
- [ ] `PUT /api/v1/admin/requests/:id/escalate` returns 422 if request is not pending
- [ ] `PUT /api/v1/admin/requests/:id/escalate` returns 422 if escalated_to equals the acting admin (cannot escalate to self)
- [ ] `PUT /api/v1/admin/requests/:id/approve` on an escalated request returns 403 if the acting admin is not the `escalated_to` admin
- [ ] `PUT /api/v1/admin/requests/:id/reject` on an escalated request returns 403 if the acting admin is not the `escalated_to` admin
- [ ] `PUT /api/v1/admin/requests/:id/approve` or `/reject` on an escalated request succeeds when the acting admin IS the `escalated_to` admin
- [ ] Vacation type CRUD accepts and persists `max_days_per_month`, `max_days_per_week`, `requires_manager_approval`, `requires_hr_approval`
- [ ] Vacation type validation rejects `max_days_per_week > 7`, `max_days_per_week > max_days_per_month`, and `max_days_per_month > balance`
- [ ] Submitting a vacation request returns 422 when the per-month cap (`max_days_per_month`) would be exceeded for any intersected month, with a message naming the offending month (`YYYY-MM`)
- [ ] Submitting a vacation request returns 422 when the per-week cap (`max_days_per_week`) would be exceeded for any intersected ISO week, with a message naming the offending ISO week
- [ ] Per-month and per-week cap checks aggregate approved+pending days (excluding cancelled/rejected) for the same vacation type and employee
- [ ] Submission with `requires_manager_approval=true` + `requires_hr_approval=true` sets `status='pending'`, `current_stage='manager_review'`
- [ ] Submission with `requires_manager_approval=true` + `requires_hr_approval=false` sets `status='pending'`, `current_stage='manager_review'`; after manager approval, `status='approved'`
- [ ] Submission with `requires_manager_approval=false` + `requires_hr_approval=true` sets `status='pending'`, `current_stage='hr_review'`
- [ ] Submission with `requires_manager_approval=false` + `requires_hr_approval=false` sets `status='approved'` immediately (auto-approved, no approval rows written)
- [ ] Submission with `requires_manager_approval=true` but requesting employee has `manager_id=null` skips the manager stage (advances to `hr_review` if HR approval required, else auto-approves)
- [ ] `GET /api/v1/employee/requests/to-review` returns only requests where (a) the requested employee's `manager_id` equals the caller's id, AND (b) `current_stage='manager_review'`; returns empty list otherwise
- [ ] `PUT /api/v1/employee/requests/:id/approve` writes a `request_approvals` row (stage=manager, action=approved, reviewer_type=employee) and advances `current_stage` to `hr_review` if HR approval is also required; otherwise sets `status='approved'`
- [ ] `PUT /api/v1/employee/requests/:id/approve` returns 403 when the caller is not the subject employee's CURRENT direct manager (resolved at action time — if `manager_id` was reassigned after submission, only the new manager can act)
- [ ] `PUT /api/v1/employee/requests/:id/approve` returns 403 when the caller is the subject employee's manager but has been deactivated (`is_active=false` on the acting employee)
- [ ] A request whose subject employee has `manager_id` pointing to a deactivated employee stays at `manager_review` (no auto-fallback); HR can unblock it by reassigning `manager_id` via the Employee API
- [ ] On submission, the request row captures `workflow_requires_manager_approval` and `workflow_requires_hr_approval` as a snapshot from the vacation type (or from `attendance_type.requires_approval` for attendance); these columns are NOT NULL and never updated after insert
- [ ] After an admin edits the vacation type's approval flags, existing pending requests continue to follow their snapshotted workflow (verified end-to-end: change flag, confirm pending request still transitions per original flags)
- [ ] New requests submitted AFTER a vacation type edit use the new flags (the snapshot captures what's current at submission)
- [ ] Attendance requests always have `workflow_requires_manager_approval=false` (manager stage does not apply to attendance)
- [ ] `PUT /api/v1/employee/requests/:id/approve` returns 422 when `current_stage != 'manager_review'` or status not pending
- [ ] `PUT /api/v1/employee/requests/:id/reject` requires `rejection_reason`; sets `status='rejected'`, `current_stage=null`, and writes a `request_approvals` row
- [ ] `PUT /api/v1/admin/requests/:id/approve` returns 422 when `current_stage='manager_review'` (admin cannot bypass manager stage)
- [ ] `PUT /api/v1/admin/requests/:id/reject` returns 422 when `current_stage='manager_review'` (admin cannot reject at manager stage either)
- [ ] `PUT /api/v1/admin/requests/:id/cancel` succeeds for a request at `current_stage='manager_review'` (cancel remains the admin's only escape hatch at manager stage)
- [ ] No `request_approvals` row is ever written with `stage='manager'` AND `reviewer_type='admin'` (invariant enforced at service layer)
- [ ] `PUT /api/v1/employee/requests/:id/cancel` succeeds when status='escalated' and the caller owns the request
- [ ] `PUT /api/v1/admin/requests/:id/cancel` succeeds when status='escalated' regardless of which admin calls it (no `escalated_to` restriction for cancel)
- [ ] Cancel on a cancelled/approved-and-already-past/rejected request returns 422
- [ ] `GET /api/v1/employee/team-requests` returns all requests where the subject employee's `manager_id` equals the caller's id, across all statuses and stages
- [ ] `GET /api/v1/employee/team-requests` supports filters (status, stage, type, employee_id, date_from, date_to) and pagination
- [ ] `GET /api/v1/employee/team-requests` returns an empty list (not 403) when the caller has no direct reports
- [ ] `GET /api/v1/employee/team-requests` does NOT expose requests from ex-direct-reports (if an employee's `manager_id` was changed away, their requests no longer appear for the former manager)
- [ ] `GET /api/v1/admin/requests/:id` and `GET /api/v1/employee/requests/:id` include the `approvals[]` history (ordered by `created_at` asc) with `{stage, action, reviewer, notes, rejection_reason?, created_at}`
- [ ] Admin list filter `stage=manager_review` returns only requests at manager review stage; `stage=hr_review` returns only requests at HR review stage
- [ ] Employee cancel on a `current_stage='manager_review'` pending request still succeeds (cancel is allowed at any stage while pending)
- [ ] `PUT /api/v1/admin/requests/:id/cancel` cancels requests at status='pending' (any stage), 'escalated' (any admin, no escalated_to restriction), or 'approved'; returns 422 for rejected/cancelled (per Clarification Q13)
- [ ] Vacation type CRUD works with unique name validation
- [ ] Attendance type CRUD works with unique name validation
- [ ] Cannot delete vacation type with pending requests (409)
- [ ] Cannot delete attendance type with pending requests (409)
- [ ] `GET /api/v1/employee/requests` returns only the authenticated employee's requests
- [ ] `POST /api/v1/employee/requests` creates a vacation request with correct total_days (excluding holidays)
- [ ] `POST /api/v1/employee/requests` creates an attendance-type request with request_date/start_time/end_time
- [ ] `POST /api/v1/employee/requests` accepts `multipart/form-data` with optional `attachments[]`; each file is persisted via `StorageService.upload` under collection `request_attachments`, and a `RequestAttachment` junction-table row links each uploaded file to the request
- [ ] Attachment upload rejects files exceeding 5MB or non-allowed MIME types (not JPEG/PNG/PDF) with 422
- [ ] Attachment upload rejects more than 5 files in a single submission with 422
- [ ] `GET /api/v1/employee/requests/:id` and `GET /api/v1/admin/requests/:id` include `attachments[]` array in the response
- [ ] Submit returns 422 when balance is insufficient (for the request's single year, or for any year in a cross-year request)
- [ ] Cross-year vacation requests (e.g., Dec 28 → Jan 5) are accepted when both years have sufficient available balance; days are deducted per calendar year
- [ ] Cross-year vacation requests are rejected with 422 when either year has insufficient available balance, naming the deficient year
- [ ] Submit returns 422 when vacation type is not yet unlocked
- [ ] Submit returns 422 when notice period is not met
- [ ] Submit returns 422 when dates overlap with existing approved/pending request
- [ ] Submit returns 422 when all selected dates are holidays/non-working days
- [ ] `PUT /api/v1/employee/requests/:id/cancel` cancels requests at status='pending' (any stage) OR status='escalated' for the owning employee; returns 422 for approved/rejected/cancelled (per Clarification Q13)
- [ ] Employee can only cancel their own requests (returns 403 for other employee's request)
- [ ] Employee can only view their own requests (returns 403 for other employee's request)
- [ ] `GET /api/v1/employee/balance` returns correct balance per vacation type
- [ ] Balance correctly prorates for mid-year joiners using floor(balance * months_remaining / 12)
- [ ] Balance shows used (approved), pending, and available correctly
- [ ] Balance shows `unlocked: false` and `available: 0` when employee hasn't met unlock_after_months
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests to admin endpoints return 403
- [ ] Non-employee requests to employee endpoints return 403
- [ ] Validation errors return 422 with `{ status: false, message, errors }` format
- [ ] Type-specific field validation works (vacation requires start_date/end_date, attendance requires request_date/start_time/end_time)
- [ ] Unit tests cover balance calculation (proration, used, pending, unlock)
- [ ] Unit tests cover submission validation (balance check, notice, overlap, holiday exclusion)
- [ ] Unit tests cover approval flow state transitions
- [ ] E2E tests cover all admin request endpoints
- [ ] E2E tests cover all admin vacation/attendance type CRUD endpoints
- [ ] E2E tests cover all employee request and balance endpoints

---

## Implementation Notes

- Use Prisma transactions for request submission to prevent race conditions on balance checks.
- Balance calculation should be extracted into a dedicated `BalanceService` for reuse.
- Holiday exclusion requires querying the holidays table (M08). Import the holiday service or repository.
- Working-day determination requires the employee's currently-effective WorkPlan (from M06). Resolve it via the employee's work plan assignment whose effective window covers the request's start_date.
- Direct manager resolution uses `Employee.manager_id` from M04. The approval workflow service must handle `manager_id=null` gracefully (skip manager stage).
- Extract approval-state-machine logic into a dedicated `ApprovalService` that owns: (a) initial stage determination on submission, (b) manager approve/reject transitions, (c) HR approve/reject/escalate transitions, (d) writing `request_approvals` rows inside the same Prisma transaction as the `requests` update.
- Per-month and per-week cap aggregation should use SQL date functions to bucket `(start_date, end_date, total_days)` pairs; for a clean implementation, consider denormalizing per-day allocations into a helper table or computing in-memory on submission only (M07 chooses in-memory on submission).
- ISO week key format: `${year}-W${twoDigitWeek}` (e.g., `2026-W15`), computed per date using ISO 8601 week numbering (weeks start Monday; week 1 contains the first Thursday of the year).
- For date overlap checking, use PostgreSQL date range overlap logic: `(start1, end1) OVERLAPS (start2, end2)`.
- The `total_days` field is calculated on submission and stored (not recalculated on every read).
- Use enums for `RequestType` and `RequestStatus` both in Prisma schema and NestJS DTOs.

---

## Log

| Date | Event | Notes |
|---|---|---|
| 2026-05-12 | Enhancement | Added employee-facing endpoints: `GET /employee/vacation-types` (returns active vacation types via `VacationTypeService.listActiveForEmployee()`) and `GET /employee/attendance-types` (returns active attendance types with current-month usage via `AttendanceTypeService.listActiveWithUsage(employeeId)`). Added `AttendanceTypeUsageResource` to `@hrm/types` extending `AttendanceTypeResource` with `monthly_requests_used` + `monthly_hours_used`. |
