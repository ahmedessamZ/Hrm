# Implementation Plan: M13 — Notification API

**Branch**: `feat/m13-notification-api` | **Date**: 2026-04-26 | **Spec**: `specs/013-notification-api/spec.md`

---

## Summary

Build an in-app + FCM push notification system. Admins broadcast to all/department/position/individual employees. Each broadcast fans out asynchronously (via `@nestjs/event-emitter`) into per-employee `notification_reads` records. Employees list, read, and badge-count their notifications. FCM push is real but degrades gracefully when Firebase credentials are absent.

---

## Technical Context

**Language/Version:** TypeScript 5 / Node.js 20 LTS
**Framework:** NestJS 10 + Prisma 5 + PostgreSQL 15
**New Package:** `firebase-admin` (FCM push)
**Async Mechanism:** `@nestjs/event-emitter` (already installed + globally registered)
**Scheduling:** `@nestjs/schedule` (already installed — used for stale token cron)
**Testing:** Jest + ts-jest (mocked PrismaService)
**Performance Goals:** No explicit SLA — PaaS single-tenant
**Constraints:** FCM graceful fallback; fan-out uses `createMany` in a Prisma transaction

---

## Constitution Check

| Principle | Status | Notes |
|---|---|---|
| I. CLAUDE.md Integrity | ✅ Pass | `update-agent-context.sh` will NOT be run |
| II. Spec-Driven Development | ✅ Pass | spec.md + clarifications complete |
| III. Module Scope Discipline | ✅ Pass | Only owns `notifications`, `notification_reads`, `device_tokens` tables |
| IV. Architectural Conventions | ✅ Pass | Controller → DTO → Service → Prisma; guards applied; no business logic in controllers |
| V. Service-Layer Test Coverage | ✅ Pass | All branching service methods will have Jest unit tests |

---

## Architecture

### Service Breakdown

```
NotificationModule
├── NotificationController          (admin: list, broadcast, detail)
├── NotificationEmployeeController  (employee: list, mark read, unread count)
├── NotificationBroadcastService    (target resolution, fan-out event listener)
├── NotificationService             (employee-facing reads: list, mark, count)
├── DeviceTokenService              (register, remove, stale-token cron)
└── FcmService                      (Firebase push with graceful fallback)
```

### Broadcast Flow

```
POST /broadcast
  → BroadcastService.create()
      1. Resolve employees synchronously (validate non-empty → 422 if empty)
      2. prisma.notification.create(...)
      3. eventEmitter.emit('notification.broadcast', { notificationId, employeeIds, sendPush })
      4. Return notification resource (recipients_count = 0 at this point)

@OnEvent('notification.broadcast')
  → BroadcastService.handleFanOut()
      prisma.$transaction([
        createMany notification_reads,
        update notification.recipients_count
      ])
      → if sendPush: FcmService.sendMulticast(employeeIds, payload)
```

### FCM Service

```
FcmService
  - onModuleInit(): if FIREBASE_SERVICE_ACCOUNT_JSON → initialize firebase-admin app
  - sendMulticast(employeeIds, payload):
      1. Fetch device tokens for employees
      2. If no tokens or firebase not initialized → return silently
      3. Send via admin.messaging().sendEachForMulticast()
      4. Update last_used_at on successful tokens
      5. Log failures (do not throw)
```

---

## Project Structure

```
apps/api/src/notification/
├── notification.module.ts
├── notification.controller.ts              (admin)
├── notification-employee.controller.ts     (employee)
├── notification-broadcast.service.ts       (fan-out + event listener)
├── notification.service.ts                 (employee reads)
├── device-token.service.ts                 (FCM token management + cron)
├── fcm.service.ts                          (Firebase push wrapper)
├── serializers/
│   ├── notification.serializer.ts
│   ├── notification-read.serializer.ts
│   └── device-token.serializer.ts
└── tests/
    ├── notification-broadcast.service.spec.ts
    ├── notification.service.spec.ts
    └── device-token.service.spec.ts

packages/dto/src/notification/
├── create-broadcast.schema.ts
├── query-notification.schema.ts
├── query-employee-notification.schema.ts
├── register-device-token.schema.ts
└── query-device-token.schema.ts            (for DELETE ?platform=)

packages/types/src/
├── notification.ts
└── device-token.ts
```

---

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `AdminGuard` | `src/common/guards/admin.guard.ts` | Admin-only route protection | `NotificationController` |
| `EmployeeGuard` | `src/common/guards/employee.guard.ts` | Employee-only route protection | `NotificationEmployeeController` |
| `PermissionsGuard` | `src/common/guards/permissions.guard.ts` | RBAC permission checks | Both controllers |
| `CurrentUser` | `src/common/decorators/current-user.decorator.ts` | Extracts auth user from request | Both controllers |
| `ZodValidationPipe` | `src/common/pipes/zod-validation.pipe.ts` | Validates DTOs via Zod | Both controllers |
| `PrismaService` | `src/prisma/prisma.service.ts` | DB access | All services |
| `EventEmitter2` | `@nestjs/event-emitter` (global) | Async fan-out event bus | `NotificationBroadcastService` |
| `@nestjs/schedule` | Already installed | `@Cron` for stale token cleanup | `DeviceTokenService` |
| `PERMISSIONS` | `src/rbac/constants/permissions.ts` | `NOTIFICATIONS_VIEW/SEND/MANAGE` | Both controllers |

---

## File Inventory

### Files to Create
- `apps/api/src/notification/notification.module.ts`
- `apps/api/src/notification/notification.controller.ts`
- `apps/api/src/notification/notification-employee.controller.ts`
- `apps/api/src/notification/device-token.controller.ts`
- `apps/api/src/notification/notification-broadcast.service.ts`
- `apps/api/src/notification/notification.service.ts`
- `apps/api/src/notification/device-token.service.ts`
- `apps/api/src/notification/fcm.service.ts`
- `apps/api/src/notification/serializers/notification.serializer.ts`
- `apps/api/src/notification/serializers/notification-read.serializer.ts`
- `apps/api/src/notification/serializers/device-token.serializer.ts`
- `apps/api/src/notification/tests/notification-broadcast.service.spec.ts`
- `apps/api/src/notification/tests/notification.service.spec.ts`
- `apps/api/src/notification/tests/device-token.service.spec.ts`
- `packages/dto/src/notification/create-broadcast.schema.ts`
- `packages/dto/src/notification/query-notification.schema.ts`
- `packages/dto/src/notification/query-employee-notification.schema.ts`
- `packages/dto/src/notification/register-device-token.schema.ts`
- `packages/dto/src/notification/query-device-token.schema.ts`
- `packages/types/src/notification.ts`
- `packages/types/src/device-token.ts`
- `apps/api/prisma/migrations/[timestamp]_m13_notifications/migration.sql`

### Files to Modify
- `apps/api/prisma/schema.prisma` — add 3 models + 3 enums + Employee/Admin relations
- `apps/api/src/app.module.ts` — import `NotificationModule`
- `packages/dto/src/index.ts` — export notification schemas
- `packages/types/src/index.ts` — export notification types
- `apps/api/package.json` — add `firebase-admin` dependency

### Files to Delete
_(none)_

---

## Implementation Phases

### Phase 1 — Schema & Migration
1. Add enums + models to `prisma/schema.prisma`
2. Add relations to `Employee` and `Admin` models
3. Run `prisma migrate dev --name m13_notifications`
4. Install `firebase-admin`: `pnpm --filter @hrm/api add firebase-admin`

### Phase 2 — DTOs & Types
5. Create Zod schemas in `packages/dto/src/notification/`
6. Export from `packages/dto/src/index.ts`
7. Create TypeScript types in `packages/types/src/notification.ts` + `device-token.ts`
8. Export from `packages/types/src/index.ts`

### Phase 3 — Services
9. `FcmService` — Firebase init with graceful fallback, `sendMulticast`, `updateLastUsedAt`
10. `NotificationBroadcastService` — `create()` (resolve + validate non-empty + emit event), `handleFanOut()` (`@OnEvent`)
11. `NotificationService` — `findAll()` (employee paginated list + filters), `markRead()`, `markAllRead()`, `unreadCount()`
12. `DeviceTokenService` — `register()` (upsert), `remove()`, `cleanupStaleTokens()` (`@Cron`)

### Phase 4 — Controllers & Serializers
13. Serializers — `notification`, `notification-read`, `device-token`
14. `NotificationController` (admin) — list, broadcast, detail
15. `NotificationEmployeeController` — list, read-all (before /:id/read), unread-count (before /:id/read), mark-read, device-token register/remove
16. `NotificationModule` — wire all providers + controllers

### Phase 5 — Registration & Tests
17. Import `NotificationModule` in `AppModule`
18. Unit tests — `NotificationBroadcastService` (target resolution, empty guard, fan-out)
19. Unit tests — `NotificationService` (list filters, mark read idempotency, unread count, employee isolation)
20. Unit tests — `DeviceTokenService` (upsert, remove 404, stale cleanup)
