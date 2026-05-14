# Employee-as-Manager — Contract

**Auth:** `JwtAuthGuard` + `EmployeeGuard` on all endpoints.
**Authorization:** additional path-level check — acting employee must match `request.employee.reportingTo` (M04 field, spec refers to it as `manager_id`). Acting employee's `status` MUST be `active`.

**Base paths:**
- `/api/v1/employee/requests/to-review` (requests awaiting my review)
- `/api/v1/employee/team-requests` (all team requests, any stage/status)
- `/api/v1/employee/requests/:id/detail-as-manager`
- `/api/v1/employee/requests/:id/approve` (manager-approve)
- `/api/v1/employee/requests/:id/reject` (manager-reject)

---

## GET `/api/v1/employee/requests/to-review`

List requests awaiting MY manager review. Returns only rows where:
- `request.employee.reportingTo == current_employee.id`
- `request.status == 'pending'`
- `request.current_stage == 'manager_review'`

### Query parameters

| Name | Type | Default |
|---|---|---|
| `type` | `vacation` \| `attendance` | — |
| `employee_id` | UUID (must be one of my direct reports) | — |
| `date_from` | `YYYY-MM-DD` | — |
| `date_to` | `YYYY-MM-DD` | — |
| `sort_by` | `created_at` \| `start_date` | `created_at` |
| `sort_order` | `asc` \| `desc` | `desc` |
| `page` | integer >= 1 | `1` |
| `per_page` | 1..100 | `15` |

### 200 Response

```json
{
  "status": true,
  "message": "Pending team reviews retrieved",
  "data": [ <RequestListItem>, ... ],
  "meta": { "page": 1, "per_page": 15, "total": 3, "total_pages": 1 }
}
```

Returns empty list (not 403) if caller has no direct reports.

---

## GET `/api/v1/employee/team-requests`

List ALL requests from my direct reports, any status/stage.

### Query parameters

| Name | Type | Default |
|---|---|---|
| `status` | `pending` \| `approved` \| `rejected` \| `cancelled` \| `escalated` | — |
| `stage` | `manager_review` \| `hr_review` | — |
| `type` | `vacation` \| `attendance` | — |
| `employee_id` | UUID (must be one of my direct reports) | — |
| `date_from` | `YYYY-MM-DD` | — |
| `date_to` | `YYYY-MM-DD` | — |
| `sort_by` | `created_at` \| `start_date` \| `status` | `created_at` |
| `sort_order` | `asc` \| `desc` | `desc` |
| `page` | integer >= 1 | `1` |
| `per_page` | 1..100 | `15` |

### 200 Response

Same envelope as `to-review`. Empty list if no direct reports.

Scope guarantee: an employee whose `reportingTo` was reassigned to a different person WILL NO LONGER appear in the former manager's team-requests list.

---

## GET `/api/v1/employee/requests/:id/detail-as-manager`

View detail of a direct report's request (any stage/status).

### 200 Response

Full `RequestResource` (incl. `approvals[]`, `attachments[]`).

### Error codes

| Code | Trigger |
|---|---|
| 403 | Subject's `reportingTo != caller.id` |
| 404 | Request not found |

---

## PUT `/api/v1/employee/requests/:id/approve`

Manager approve at `current_stage='manager_review'`.

### Authorization rules (dynamic resolution, per Clarification Q9)

- `request.employee.reportingTo == caller.id` (resolved at action time; changes to `reportingTo` are honored immediately).
- `caller.status == 'active'`.

### Request body

```json
{ "notes": "string (optional, max 1000)" }
```

### Behavior

1. Validates state: `status='pending'` AND `current_stage='manager_review'`.
2. Writes `request_approvals` row with `stage='manager'`, `action='approved'`, `reviewer_type='employee'`, `reviewer_id=caller.id`.
3. Reads `request.workflow_requires_hr_approval` (SNAPSHOT — not the live vacation_type flag per Q11):
   - If true: set `current_stage='hr_review'` (status stays `pending`).
   - If false: set `status='approved'`, `current_stage=null`, `reviewed_by=caller.id`, `reviewer_type='employee'`, `reviewed_at=now()`.
4. All in one Prisma transaction.

### 200 Response

```json
{
  "status": true,
  "message": "Request approved",
  "data": <RequestResource>
}
```

### Error codes

| Code | Trigger |
|---|---|
| 403 | `reportingTo != caller.id` OR `caller.status != 'active'` |
| 404 | Request not found |
| 422 | `status != 'pending'` OR `current_stage != 'manager_review'` |

---

## PUT `/api/v1/employee/requests/:id/reject`

Manager reject at `current_stage='manager_review'`.

### Request body

```json
{ "rejection_reason": "string (required, max 1000)" }
```

### Behavior

1. Validates state and authorization (same as approve).
2. Writes `request_approvals` row with `stage='manager'`, `action='rejected'`, `rejection_reason`.
3. Sets `status='rejected'`, `current_stage=null`, `rejection_reason` on request, `reviewed_by=caller.id`, `reviewer_type='employee'`, `reviewed_at=now()`.

### 200 Response

```json
{
  "status": true,
  "message": "Request rejected",
  "data": <RequestResource>
}
```

### Error codes

Same as approve, plus:
- 422 if `rejection_reason` missing.
