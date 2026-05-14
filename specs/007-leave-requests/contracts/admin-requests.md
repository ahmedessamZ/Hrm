# Admin Request Management — Contract

**Auth:** `JwtAuthGuard` + `AdminGuard` on all endpoints.
**Base path:** `/api/v1/admin/requests`

---

## GET `/api/v1/admin/requests`

List all requests with filters and pagination.

### Query parameters

| Name | Type | Default | Notes |
|---|---|---|---|
| `status` | `pending` \| `approved` \| `rejected` \| `cancelled` \| `escalated` | — | Single value |
| `stage` | `manager_review` \| `hr_review` | — | Narrows to `status='pending'` at this stage |
| `type` | `vacation` \| `attendance` | — | |
| `employee_id` | UUID | — | |
| `department_id` | UUID | — | Joins via `employee.department_id` |
| `date_from` | `YYYY-MM-DD` | — | Matches `start_date` (vacation) or `request_date` (attendance) >= value |
| `date_to` | `YYYY-MM-DD` | — | Matches `start_date`/`request_date` <= value |
| `sort_by` | `created_at` \| `start_date` \| `status` | `created_at` | |
| `sort_order` | `asc` \| `desc` | `desc` | |
| `page` | integer >= 1 | `1` | |
| `per_page` | 1..100 | `15` | |

### 200 Response

```json
{
  "status": true,
  "message": "Requests retrieved",
  "data": [ <RequestListItem>, ... ],
  "meta": { "page": 1, "per_page": 15, "total": 42, "total_pages": 3 }
}
```

`RequestListItem` — slim version of RequestResource (no `approvals[]`, no `attachments[]` full details; just a count).

---

## GET `/api/v1/admin/requests/:id`

### 200 Response

```json
{
  "status": true,
  "message": "Request retrieved",
  "data": <RequestResource>
}
```

`RequestResource` shape: see [spec.md § Resource Shape](../spec.md#resource-shape-json-examples). Includes `approvals[]` (full history, chronological) and `attachments[]`.

### 404 — request not found.

---

## PUT `/api/v1/admin/requests/:id/approve`

Admin approves at HR stage (`current_stage='hr_review'`) or approves an escalated request (if acting admin is the `escalated_to`).

### Request body

```json
{ "notes": "string (optional, max 1000)" }
```

### 200 Response

```json
{
  "status": true,
  "message": "Request approved",
  "data": <RequestResource> // status='approved', approvals[] includes new hr/approved row
}
```

### Error status codes

| Code | Trigger |
|---|---|
| 401 | No JWT |
| 403 | Not admin; or acting admin ≠ `escalated_to` on an escalated request |
| 404 | Request not found |
| 422 | `status != 'pending'` AND `status != 'escalated'`; OR `current_stage='manager_review'` (admin cannot bypass manager stage) |

---

## PUT `/api/v1/admin/requests/:id/reject`

### Request body

```json
{ "rejection_reason": "string (required, max 1000)" }
```

### 200 Response

Same shape as approve, with `status='rejected'` and new approval row.

### Error status codes

Same as approve, plus:
- 422 if `rejection_reason` missing or empty.

---

## PUT `/api/v1/admin/requests/:id/escalate`

Only valid at `current_stage='hr_review'`.

### Request body

```json
{ "escalated_to": "uuid of another admin" }
```

### 200 Response

Request with `status='escalated'`, `escalated_to` set, `current_stage` remains `hr_review`.

### Error status codes

| Code | Trigger |
|---|---|
| 422 | Not pending at hr_review; OR escalated_to equals acting admin id; OR escalated_to admin does not exist / is not active |

---

## PUT `/api/v1/admin/requests/:id/cancel`

### Request body

```json
{ "notes": "string (optional, max 1000)" }
```

### Allowed source states

- `status='pending'` (any stage)
- `status='escalated'` (any admin, no `escalated_to` restriction)
- `status='approved'`

### 200 Response

Request with `status='cancelled'`, `current_stage=null`.

### Error status codes

- 422 if `status` is already `cancelled` or `rejected`.
