# M13 — Quickstart

## Prerequisites
- M04 (Employee API) complete ✅
- Firebase project (optional — FCM gracefully skipped if not configured)

## Environment Variables
Add to `apps/api/.env`:
```bash
# Optional — if absent, push notifications are silently skipped
FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account","project_id":"..."}'
```

## Install New Dependency
```bash
pnpm --filter @hrm/api add firebase-admin
```

## Run Migration
```bash
pnpm db:migrate
# Migration name: m13_notifications
```

## Seed Notification Permissions
Notification permissions are already defined in `src/rbac/constants/permissions.ts`:
- `NOTIFICATIONS_VIEW`
- `NOTIFICATIONS_SEND`
- `NOTIFICATIONS_MANAGE`

Assign them to the appropriate roles via the existing seed or admin UI.

## Test Broadcast Flow (manual)
```bash
# 1. Create a broadcast
POST /api/v1/admin/notifications/broadcast
{ "title": "Test", "body": "Hello", "target_type": "all" }

# 2. Check fan-out (slight delay — async)
GET /api/v1/admin/notifications/:id
# → recipients_count should match active employee count

# 3. Check employee view
GET /api/v1/employee/notifications
# → should contain the broadcast

# 4. Mark as read
PATCH /api/v1/employee/notifications/:notificationReadId/read

# 5. Check unread count dropped
GET /api/v1/employee/notifications/unread-count
```
