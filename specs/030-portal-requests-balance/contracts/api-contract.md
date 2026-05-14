# API Contract — M030 Portal Requests & Balance

All endpoints are under `/api/v1/`. Employee guard required (`hrm_access_token` cookie).

---

## GET /employee/requests

List the authenticated employee's requests.

**Query params:** `status?`, `type?`, `page?`, `per_page?`

**Response:**
```json
{
  "status": true,
  "message": "Requests retrieved",
  "data": [
    {
      "id": "uuid",
      "type": "vacation",
      "vacation_type_id": "uuid",
      "attendance_type_id": null,
      "status": "pending",
      "current_stage": null,
      "reason": "Family vacation",
      "start_date": "2025-05-01",
      "end_date": "2025-05-05",
      "request_date": null,
      "total_days": 3,
      "hours": null,
      "created_at": "2025-04-07T10:00:00Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 5, "totalPages": 1 }
}
```

---

## GET /employee/requests/:id

Get a single request with full detail.

**Response:**
```json
{
  "status": true,
  "data": {
    "id": "uuid",
    "type": "vacation",
    "vacation_type_name": "Annual Leave",
    "attendance_type_name": null,
    "status": "rejected",
    "reason": "Family vacation",
    "start_date": "2025-05-01",
    "end_date": "2025-05-05",
    "request_date": null,
    "start_time": null,
    "end_time": null,
    "total_days": 3,
    "hours": null,
    "rejection_reason": "Insufficient notice",
    "reviewed_by": "Ahmed Manager",
    "reviewed_at": "2025-04-09T14:00:00Z",
    "attachment_url": null,
    "created_at": "2025-04-07T10:00:00Z"
  }
}
```

---

## POST /employee/requests

Submit a new request. Body is `multipart/form-data`.

**Fields:**
- `type` — `"vacation"` | `"attendance"`
- `reason` — string
- `vacation_type_id` — UUID (vacation only)
- `start_date` — YYYY-MM-DD (vacation only)
- `end_date` — YYYY-MM-DD (vacation only)
- `attendance_type_id` — UUID (attendance only)
- `request_date` — YYYY-MM-DD (attendance only)
- `start_time` — HH:mm (attendance only)
- `end_time` — HH:mm (attendance only)
- `attachments` — File[] (optional, up to 5 files, max 5MB each)

**Response:** `201` with created `RequestListItem`

---

## PUT /employee/requests/:id/cancel

Cancel a pending request.

**Response:** `200` with updated `RequestListItem` (status = `cancelled`)

---

## GET /employee/balance

Get the employee's leave balance per vacation type.

**Query params:** `year?` (default: current year)

**Response:**
```json
{
  "status": true,
  "data": [
    {
      "vacation_type_id": "uuid",
      "vacation_type_name": "Annual Leave",
      "year": 2025,
      "total": 21,
      "used": 5,
      "pending": 3,
      "available": 13,
      "unlocked": true
    }
  ]
}
```

---

## GET /employee/vacation-types

List vacation types the employee is eligible for.

**Response:** `ApiResponse<VacationTypeResource[]>` — includes all VacationType fields (balance, isPaid, noticeDays, unlockAfterMonths, etc.)

---

## GET /employee/attendance-types

List attendance types with current-month usage data embedded.

**Response:** `ApiResponse<AttendanceTypeUsageResource[]>` — includes `monthly_requests_used`, `monthly_hours_used` alongside all AttendanceType fields.
