# M13 — API Contracts

## Admin Endpoints

### POST /api/v1/admin/notifications/broadcast
**Guards:** JwtAuthGuard (global), AdminGuard, PermissionsGuard(`NOTIFICATIONS_SEND`)
**Returns:** 201 with `NotificationResource`

Request body:
```json
{
  "title": "Eid Holiday Announcement",
  "body": "The office will be closed from April 10-12.",
  "type": "announcement",
  "target_type": "department",
  "target_ids": ["uuid-dept-1"],
  "data": { "screen": "announcements" },
  "send_push": true
}
```

Validation:
- `target_ids` required + non-empty when `target_type != all`
- Resolved employee list must be non-empty → 422 "No active employees found for the selected target"
- `token` length 100–200 characters (device token endpoint only)

Response (201):
```json
{
  "status": true,
  "message": "Notification broadcast created",
  "data": {
    "id": "uuid",
    "title": "...",
    "type": "announcement",
    "target_type": "department",
    "target_ids": ["uuid-dept-1"],
    "data": null,
    "sent_by": { "id": "uuid", "name": "HR Manager" },
    "recipients_count": 0,
    "created_at": "2026-04-26T09:00:00.000Z"
  }
}
```
Note: `recipients_count` is 0 at response time — fan-out is async.

---

### GET /api/v1/admin/notifications
**Guards:** JwtAuthGuard, AdminGuard, PermissionsGuard(`NOTIFICATIONS_VIEW`)
**Query:** `?search=&type=&target_type=&sort_by=created_at&sort_order=desc&page=1&limit=15`

Response (200): paginated `{ data: NotificationResource[], meta: { page, limit, total, totalPages } }`

---

### GET /api/v1/admin/notifications/:id
**Guards:** JwtAuthGuard, AdminGuard, PermissionsGuard(`NOTIFICATIONS_VIEW`)

Response (200): `NotificationResource` with `read_count` and `unread_count` added.

---

## Employee Endpoints

### GET /api/v1/employee/notifications
**Guards:** JwtAuthGuard (global), EmployeeGuard
**Query:** `?is_read=false&type=announcement&page=1&limit=15`

Response (200): paginated `{ data: NotificationReadResource[], meta }`

---

### PATCH /api/v1/employee/notifications/read-all
**Guards:** JwtAuthGuard, EmployeeGuard
**Note:** Must be declared BEFORE `/:id/read` in controller to avoid route conflict.
Response (200): `{ status: true, message: "All notifications marked as read" }`

---

### PATCH /api/v1/employee/notifications/:id/read
**Guards:** JwtAuthGuard, EmployeeGuard
- 404 if `notification_read.employee_id != authenticated employee`
- Idempotent — already-read records return 200 without error

Response (200): `NotificationReadResource`

---

### GET /api/v1/employee/notifications/unread-count
**Note:** Must be declared BEFORE `/:id/read` in controller.
Response (200): `{ "unread_count": 5 }`

---

### POST /api/v1/employee/device-tokens
**Guards:** JwtAuthGuard, EmployeeGuard
Request body: `{ "token": "fcm-token-string", "platform": "android" }`
- Upsert: replaces existing token for same platform
- Token: 100–200 chars, required

Response (201): `{ "id": "uuid", "platform": "android", "created_at": "..." }`

---

### DELETE /api/v1/employee/device-tokens?platform=android|ios
**Guards:** JwtAuthGuard, EmployeeGuard
- 404 if no token for platform

Response (204): no body
