# M13 — Notification API

**Status:** `complete`
**Layer:** backend
**Depends on:** M04
**Required by:** M26
**Plan gate:** all

---

## Clarifications

### Session 2026-04-26

- Q: How should FCM be implemented given `fcm.service.ts` doesn't exist? → A: Real FCM with graceful fallback — if `FIREBASE_SERVICE_ACCOUNT_JSON` is not configured, push is silently skipped and in-app notification is still created normally.
- Q: How should broadcast fan-out be handled? → A: Fire-and-forget via `@nestjs/event-emitter` (already installed). HTTP returns immediately after creating the Notification record; fan-out (createMany notification_reads + recipients_count update + FCM dispatch) runs asynchronously inside a transaction in an event listener.
- Q: What if the resolved employee list is empty (e.g. department has no active employees)? → A: Resolve the employee list synchronously before creating the notification; return 422 "No active employees found for the selected target" if empty. The actual createMany fan-out still runs async via the event.
- Q: Should the 90-day stale device token cleanup cron be implemented in M13 or deferred? → A: Implement in M13 — `@Cron` job runs daily, deletes tokens where `last_used_at < now() - 90 days`.
- Q: Should `DELETE /employee/device-tokens` accept `platform` in the request body or as a query param? → A: Query param — `DELETE /device-tokens?platform=android`.

---

## Spec

Notification system covering in-app notifications and FCM push notifications. HR admins broadcast notifications targeting all employees, specific departments, positions, or individual employees. Each broadcast creates individual `notification_reads` records per target employee for tracking read status. Employees view their notification list, mark notifications as read (single or all), and check unread counts for badge display. This is a PaaS module — no multi-tenancy, no feature flags.

---

## Scope

### In scope
- Admin: create broadcast notification targeting all/department/position/individual employees
- Admin: view broadcast history with delivery stats
- Admin: view broadcast detail
- Broadcast fan-out: creates individual `notification_reads` per target employee
- Employee: list own notifications (paginated, newest first)
- Employee: mark single notification as read
- Employee: mark all notifications as read
- Employee: get unread notification count (for badge display)
- FCM push notification delivery alongside in-app storage
- Notification types: general, request_update, announcement, system
- Target types: all, department, position, individual

### Out of scope
- Email notification delivery (handled by individual modules)
- Notification preferences / opt-out settings
- Real-time WebSocket notifications (future)
- Notification templates management
- Scheduled / delayed notifications
- SMS notifications
- Rich media in notifications (images, buttons)

---

## Database Tables

### Prisma Schema

```prisma
enum NotificationType {
  general
  request_update
  announcement
  system
}

enum NotificationTargetType {
  all
  department
  position
  individual
}

model Notification {
  id                String                   @id @db.Uuid
  title             String                   @db.VarChar(255)
  body              String                   @db.Text
  type              NotificationType         @default(general)
  target_type       NotificationTargetType
  target_ids        Json?                    @db.JsonB
  data              Json?                    @db.JsonB
  sent_by           String                   @db.Uuid
  recipients_count  Int                      @default(0)
  created_at        DateTime                 @default(now()) @db.Timestamptz

  sender            Admin                    @relation(fields: [sent_by], references: [id])
  reads             NotificationRead[]

  @@index([created_at])
  @@map("notifications")
}

model NotificationRead {
  id                String    @id @db.Uuid
  notification_id   String    @db.Uuid
  employee_id       String    @db.Uuid
  read_at           DateTime? @db.Timestamptz
  created_at        DateTime  @default(now()) @db.Timestamptz

  notification      Notification @relation(fields: [notification_id], references: [id], onDelete: Cascade)
  employee          Employee     @relation(fields: [employee_id], references: [id], onDelete: Cascade)

  @@unique([notification_id, employee_id])
  @@index([employee_id, read_at])
  @@index([employee_id, created_at])
  @@map("notification_reads")
}

enum DevicePlatform {
  android
  ios
}

model DeviceToken {
  id            String          @id @db.Uuid
  employee_id   String          @db.Uuid
  token         String          @db.VarChar(255)
  platform      DevicePlatform
  last_used_at  DateTime?       @db.Timestamptz
  created_at    DateTime        @default(now()) @db.Timestamptz
  updated_at    DateTime        @updatedAt @db.Timestamptz

  employee      Employee        @relation(fields: [employee_id], references: [id], onDelete: Cascade)

  @@unique([employee_id, platform])
  @@map("device_tokens")
}
```

---

## API Endpoints

### Admin Endpoints (guards: `AdminGuard`, `PermissionsGuard` — `JwtAuthGuard` is APP_GUARD, applied globally)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/notifications` | Broadcast history (paginated) |
| POST | `/api/v1/admin/notifications/broadcast` | Create and send broadcast notification |
| GET | `/api/v1/admin/notifications/:id` | View broadcast detail with delivery stats |

#### Admin Query Parameters (GET list)

`?search=holiday&type=announcement&target_type=all&sort_by=created_at&sort_order=desc&page=1&limit=15`

- `search` — matches against `title`, `body`
- `type` — exact match on NotificationType enum
- `target_type` — exact match on NotificationTargetType enum
- `sort_by` — one of: `created_at`, `recipients_count` (default: `created_at`)
- `sort_order` — `asc` or `desc` (default: `desc`)
- `page` — page number (default: 1)
- `limit` — items per page (default: 15, max: 100)

### Employee Endpoints (guards: `EmployeeGuard` — `JwtAuthGuard` is APP_GUARD, applied globally)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/notifications` | My notifications (paginated, newest first) |
| PATCH | `/api/v1/employee/notifications/:id/read` | Mark single notification as read |
| PATCH | `/api/v1/employee/notifications/read-all` | Mark all notifications as read |
| GET | `/api/v1/employee/notifications/unread-count` | Get unread badge count |
| POST | `/api/v1/employee/device-tokens` | Register/update device token |
| DELETE | `/api/v1/employee/device-tokens?platform=android\|ios` | Remove device token |

#### Employee Query Parameters (GET list)

`?is_read=false&type=announcement&page=1&limit=15`

- `is_read` — boolean filter: `true` (read only), `false` (unread only), omit for all
- `type` — filter by notification type
- `page` — page number (default: 1)
- `limit` — items per page (default: 15, max: 100)

---

## Resource Shapes

### NotificationResource (Admin — broadcast history)

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "title": "Eid Holiday Announcement",
  "body": "The office will be closed from April 10-12 for Eid Al-Fitr.",
  "type": "announcement",
  "target_type": "all",
  "target_ids": null,
  "data": null,
  "sent_by": {
    "id": "660e8400-e29b-41d4-a716-446655440001",
    "name": "HR Manager"
  },
  "recipients_count": 87,
  "created_at": "2026-04-01T09:00:00.000Z"
}
```

### NotificationResource (Admin — detail with read stats)

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "title": "Eid Holiday Announcement",
  "body": "The office will be closed from April 10-12 for Eid Al-Fitr.",
  "type": "announcement",
  "target_type": "department",
  "target_ids": ["770e8400-e29b-41d4-a716-446655440002"],
  "data": null,
  "sent_by": {
    "id": "660e8400-e29b-41d4-a716-446655440001",
    "name": "HR Manager"
  },
  "recipients_count": 25,
  "read_count": 18,
  "unread_count": 7,
  "created_at": "2026-04-01T09:00:00.000Z"
}
```

### NotificationReadResource (Employee)

```json
{
  "id": "880e8400-e29b-41d4-a716-446655440003",
  "notification": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "title": "Eid Holiday Announcement",
    "body": "The office will be closed from April 10-12 for Eid Al-Fitr.",
    "type": "announcement",
    "data": null
  },
  "is_read": false,
  "read_at": null,
  "created_at": "2026-04-01T09:00:00.000Z"
}
```

### UnreadCountResponse

```json
{
  "status": true,
  "message": "Unread count retrieved",
  "data": {
    "unread_count": 5
  }
}
```

---

## Validation Rules

### Create Broadcast (`CreateBroadcastDto`)

| Field | Rules |
|---|---|
| `title` | required, string, maxLength: 255 |
| `body` | required, string, maxLength: 5000 |
| `type` | optional, enum: `general`, `request_update`, `announcement`, `system` (default: `general`) |
| `target_type` | required, enum: `all`, `department`, `position`, `individual` |
| `target_ids` | required when `target_type` is not `all`; array of UUIDs; each must exist in respective table (departments, positions, or employees) |
| `data` | optional, JSON object (arbitrary metadata for frontend deep-linking) |
| `send_push` | optional, boolean (default: true) |

### Business Validations

- When `target_type = all`: `target_ids` must be null or omitted
- When `target_type = department`: `target_ids` must contain valid department UUIDs
- When `target_type = position`: `target_ids` must contain valid position UUIDs
- When `target_type = individual`: `target_ids` must contain valid employee UUIDs
- All target types: resolved active employee list must be non-empty — return 422 "No active employees found for the selected target" if empty

---

## Business Rules

1. **Broadcast fan-out:** The HTTP request creates the `Notification` record and returns immediately. A `@nestjs/event-emitter` event (`notification.broadcast`) is emitted and handled asynchronously: resolves target employees, runs `createMany notification_reads` + `recipients_count` update inside a single Prisma transaction, then dispatches FCM push.
2. **Target resolution:**
   - `all` — all active employees
   - `department` — all active employees in the specified department(s)
   - `position` — all active employees with the specified position(s)
   - `individual` — the specific employee(s) listed in `target_ids`
3. **Recipients count:** Stored on the notification record after fan-out for quick display.
4. **FCM push:** If `send_push = true`, after creating notification_reads records, dispatch FCM push to all target employees who have registered device tokens. FCM failures are logged but do not fail the broadcast. If `FIREBASE_SERVICE_ACCOUNT_JSON` is not configured, push is silently skipped — in-app notification is still created normally.
5. **Mark read:** Sets `read_at = now()` on the notification_read record. Idempotent — marking an already-read notification does not error.
6. **Mark all read:** Updates all unread notification_reads for the authenticated employee in a single query.
7. **Unread count:** Counts notification_reads where `employee_id = auth user` AND `read_at IS NULL`.
8. **Employee isolation:** Employee A can only see and interact with their own notification_reads records.
9. **Device token registration:** Token must be 100-200 characters and match FCM token pattern. Upsert behavior: only one token per platform per employee; new registration replaces old token for the same platform.
10. **Device token lifecycle:** Track `last_used_at` on each successful push delivery. Stale token cleanup: a `@Cron` job runs daily and permanently deletes tokens where `last_used_at < now() - 90 days`.
11. **Device token removal:** `DELETE /api/v1/employee/device-tokens?platform=android|ios` removes the token for the authenticated employee on the specified platform.

---

## Frontend Pages

> Frontend is covered in M26 (Holiday & Notification Pages). This module is backend only.

---

## Files to Create

### Backend (NestJS)

```
src/notification/notification.module.ts
src/notification/notification.service.ts
src/notification/notification-broadcast.service.ts
src/notification/notification.controller.ts             — Admin routes
src/notification/notification-employee.controller.ts    — Employee routes
src/notification/dto/create-broadcast.dto.ts
src/notification/dto/query-notification.dto.ts
src/notification/dto/query-employee-notification.dto.ts
src/notification/entities/notification.entity.ts
src/notification/entities/notification-read.entity.ts
src/notification/notification.service.spec.ts
src/notification/notification-broadcast.service.spec.ts
src/notification/notification.controller.spec.ts
src/notification/notification-employee.controller.spec.ts
src/notification/dto/register-device-token.dto.ts
src/notification/dto/remove-device-token.dto.ts
src/notification/device-token.service.ts
src/notification/device-token.service.spec.ts
prisma/migrations/XXXXXX_create_notifications_and_notification_reads_tables/migration.sql
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `src/common/guards/jwt-auth.guard.ts` | Auth guard for all endpoints |
| `src/common/guards/admin.guard.ts` | Admin-only guard |
| `src/common/guards/employee.guard.ts` | Employee guard |
| `src/common/dto/pagination.dto.ts` | Base pagination query params |
| `src/common/interceptors/response.interceptor.ts` | Wraps responses in `{ status, message, data }` |
| `src/employee/employee.service.ts` | Resolve target employees for broadcast |
| `src/fcm/fcm.service.ts` | Send FCM push notifications (if exists, or create) |
| `prisma/schema.prisma` | Add Notification, NotificationRead models and enums |

---

## Implementation Steps

1. Add `NotificationType` and `NotificationTargetType` enums to Prisma schema
2. Add `Notification` and `NotificationRead` models with indexes and relations
3. Run `prisma migrate dev` to generate migration
4. Create `CreateBroadcastDto`, `QueryNotificationDto`, `QueryEmployeeNotificationDto` with Zod schemas from @hrm/dto
5. Create `NotificationBroadcastService` with target resolution logic (all/department/position/individual)
6. Implement fan-out: resolve employees, batch-create notification_reads, update recipients_count
7. Implement FCM push dispatch: iterate device tokens, send via FCM service, log failures
8. Create `NotificationService` (employee-facing: list with filters, mark read, mark all read, unread count)
9. Create `NotificationController` (admin) — list broadcasts, create broadcast, view detail with read stats
10. Create `NotificationEmployeeController` — list, mark read, mark all read, unread count
11. Create `NotificationModule` with all controllers and services
12. Register module in `AppModule`
13. Write unit tests for `NotificationBroadcastService` (target resolution, fan-out, FCM dispatch)
14. Write unit tests for `NotificationService` (list, mark read, unread count)
15. Write e2e tests for admin endpoints: create broadcast, list, detail with stats
16. Write e2e tests for employee endpoints: list, mark read, mark all read, unread count, isolation

---

## Acceptance Criteria

- [ ] `POST /api/v1/admin/notifications/broadcast` creates notification and fan-out notification_reads for all target employees
- [ ] Broadcast targeting `all` creates records for every active employee
- [ ] Broadcast targeting `department` creates records only for employees in specified department(s)
- [ ] Broadcast targeting `position` creates records only for employees with specified position(s)
- [ ] Broadcast targeting `individual` creates records only for specified employee(s)
- [ ] `POST /api/v1/admin/notifications/broadcast` returns 422 if `target_ids` missing when `target_type != all`
- [ ] `POST /api/v1/admin/notifications/broadcast` returns 422 if `target_ids` contain non-existent UUIDs
- [ ] `recipients_count` on notification matches actual number of notification_reads created
- [ ] FCM push is dispatched when `send_push = true` (FCM failures are logged, not thrown)
- [ ] `GET /api/v1/admin/notifications` returns paginated broadcast history with filters
- [ ] `GET /api/v1/admin/notifications/:id` returns broadcast detail with `read_count` and `unread_count`
- [ ] `GET /api/v1/employee/notifications` returns only the authenticated employee's notifications (newest first)
- [ ] `GET /api/v1/employee/notifications?is_read=false` returns only unread notifications
- [ ] `GET /api/v1/employee/notifications?type=announcement` filters by notification type
- [ ] `PATCH /api/v1/employee/notifications/:id/read` sets `read_at` timestamp on notification_read
- [ ] `PATCH /api/v1/employee/notifications/:id/read` is idempotent (re-marking read does not error)
- [ ] `PATCH /api/v1/employee/notifications/:id/read` returns 404 if notification_read belongs to different employee
- [ ] `PATCH /api/v1/employee/notifications/read-all` marks all unread notifications as read in one query
- [ ] `GET /api/v1/employee/notifications/unread-count` returns correct count of unread notifications
- [ ] `POST /api/v1/employee/device-tokens` registers a new device token for the authenticated employee
- [ ] `POST /api/v1/employee/device-tokens` upserts: replaces existing token for the same platform
- [ ] `POST /api/v1/employee/device-tokens` returns 422 if token is not 100-200 characters
- [ ] `POST /api/v1/employee/device-tokens` returns 422 if platform is not `android` or `ios`
- [ ] `DELETE /api/v1/employee/device-tokens` removes the device token for the specified platform
- [ ] `DELETE /api/v1/employee/device-tokens` returns 404 if no token exists for the platform
- [ ] Employee A cannot see or mark Employee B's notifications
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests to admin endpoints return 403
- [ ] Non-employee requests to employee endpoints return 403
- [ ] Validation errors return 422 with field-level messages in `{ status: false, message, errors }` format
- [ ] All endpoints have unit and e2e tests covering: success, 401, 403, 404, 422

---

## Log

| Date | Event | Notes |
|---|---|---|
