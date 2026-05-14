# Tasks: M13 — Notification API

**Input**: `specs/013-notification-api/` (spec.md, plan.md, data-model.md, contracts/, research.md)
**Branch**: `feat/m13-notification-api`

## Format: `[ID] [P?] [Story?] Description`
- **[P]**: Can run in parallel (different files, no shared dependencies)
- **[Story]**: Which user story this task belongs to

---

## Phase 1: Setup

**Purpose**: Install new dependency and prepare environment.

- [ ] T001 Install `firebase-admin` package: `pnpm --filter @hrm/api add firebase-admin`
- [ ] T002 [P] Add `FIREBASE_SERVICE_ACCOUNT_JSON=` placeholder to `apps/api/.env.example` (optional env var, absent = FCM skipped)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, migration, DTOs, and shared types — required by all user stories.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T003 Add `NotificationType`, `NotificationTargetType`, `DevicePlatform` enums to `apps/api/prisma/schema.prisma`
- [ ] T004 Add `Notification`, `NotificationRead`, `DeviceToken` models to `apps/api/prisma/schema.prisma` (per `data-model.md`)
- [ ] T005 Add `notificationReads NotificationRead[]` and `deviceTokens DeviceToken[]` relations to `Employee` model in `apps/api/prisma/schema.prisma`
- [ ] T006 Add `sentNotifications Notification[]` relation to `Admin` model in `apps/api/prisma/schema.prisma`
- [ ] T007 Run migration: `pnpm db:migrate` (name: `m13_notifications`) to generate `apps/api/prisma/migrations/[timestamp]_m13_notifications/migration.sql`
- [ ] T008 [P] Create `CreateBroadcastSchema` + `CreateBroadcastDto` in `packages/dto/src/notification/create-broadcast.schema.ts` — fields: `title`, `body`, `type`, `target_type`, `target_ids`, `data`, `send_push`; `.superRefine` to require `target_ids` when `target_type != all`
- [ ] T009 [P] Create `QueryNotificationSchema` + `QueryNotificationDto` in `packages/dto/src/notification/query-notification.schema.ts` — fields: `search`, `type`, `target_type`, `sort_by` (created_at|recipients_count), `sort_order`, `page`, `limit`
- [ ] T010 [P] Create `QueryEmployeeNotificationSchema` + `QueryEmployeeNotificationDto` in `packages/dto/src/notification/query-employee-notification.schema.ts` — fields: `is_read` (boolean coerce, optional), `type`, `page`, `limit`
- [ ] T011 [P] Create `RegisterDeviceTokenSchema` + `RegisterDeviceTokenDto` in `packages/dto/src/notification/register-device-token.schema.ts` — fields: `token` (string, min 100, max 200), `platform` (enum: android|ios)
- [ ] T012 [P] Create `QueryDeviceTokenSchema` + `QueryDeviceTokenDto` in `packages/dto/src/notification/query-device-token.schema.ts` — field: `platform` (enum: android|ios, required)
- [ ] T013 Export all notification schemas from `packages/dto/src/index.ts`
- [ ] T014 [P] Create `NotificationResource`, `NotificationReadResource`, `UnreadCountResponse` types in `packages/types/src/notification.ts`
- [ ] T015 [P] Create `DeviceTokenResource` type in `packages/types/src/device-token.ts`
- [ ] T016 Export notification + device-token types from `packages/types/src/index.ts`

**Checkpoint**: Schema migrated, DTOs and types published — user story implementation can begin.

---

## Phase 3: User Story 1 — Admin Broadcast (P1) 🎯 MVP

**Goal**: Admin can create a broadcast notification targeting employees; fan-out creates per-employee notification_reads asynchronously; FCM push dispatched if configured.

**Independent Test**: `POST /api/v1/admin/notifications/broadcast` with `target_type: all` creates a `Notification` record; after async fan-out, `recipients_count` matches active employee count; employee can see notification in their list.

- [ ] T017 [US1] Create `FcmService` in `apps/api/src/notification/fcm.service.ts`:
  - `onModuleInit()` — parse `FIREBASE_SERVICE_ACCOUNT_JSON`; initialize `firebase-admin` app if present; log warning if absent
  - `sendMulticast(employeeIds: string[], payload: { title, body, data })` — fetch device tokens for employees via Prisma; skip silently if no tokens or Firebase not initialized; call `admin.messaging().sendEachForMulticast()`; update `last_used_at` on successful token IDs; log failures without throwing
- [ ] T018 [US1] Create `NotificationBroadcastService` in `apps/api/src/notification/notification-broadcast.service.ts`:
  - `resolveEmployees(targetType, targetIds)` — query active (`deletedAt: null`, `status: active`) employees by target type; return `string[]` of IDs
  - `validateTargetIds(targetType, targetIds)` — for `department`: confirm all UUIDs exist in `departments` table; for `position`: confirm all UUIDs exist in `positions` table; for `individual`: confirm all UUIDs exist in `employees` table (`deletedAt: null`); throw `BadRequestException("One or more target IDs not found")` if any UUID is missing
  - `create(dto, adminId)` — call `validateTargetIds()` when `target_type != all`; call `resolveEmployees()`; throw `BadRequestException("No active employees found for the selected target")` if empty; `prisma.notification.create()`; `eventEmitter.emit('notification.broadcast', { notificationId, employeeIds, sendPush })`; return created notification
  - `handleFanOut({ notificationId, employeeIds, sendPush })` — `@OnEvent('notification.broadcast')`; `prisma.$transaction([ createMany notification_reads, update recipients_count ])`; if `sendPush`: call `FcmService.sendMulticast()`
- [ ] T019 [US1] Create `apps/api/src/notification/serializers/notification.serializer.ts` — serialize `Notification` with nested `sent_by: { id, name }`; include optional `read_count` + `unread_count` for admin detail view
- [ ] T020 [US1] Create `NotificationController` in `apps/api/src/notification/notification.controller.ts`:
  - `@Controller('admin/notifications')` + `@UseGuards(AdminGuard, PermissionsGuard)`
  - `POST /broadcast` — `@Permissions(NOTIFICATIONS_SEND)`; validate via `CreateBroadcastSchema`; extract `@CurrentUser()` for `adminId`; call `broadcastService.create()`; return serialized notification
- [ ] T021 [US1] Write unit tests for `NotificationBroadcastService` in `apps/api/src/notification/tests/notification-broadcast.service.spec.ts`:
  - `resolveEmployees` — returns IDs for each target type; respects `deletedAt: null` + `status: active`
  - `validateTargetIds` — throws `BadRequestException("One or more target IDs not found")` when any UUID is missing from respective table
  - `create` — throws `BadRequestException` when resolved list is empty; emits event with correct payload; returns notification
  - `handleFanOut` — calls `createMany` + `update` in transaction; calls `FcmService.sendMulticast` when `sendPush: true`; skips FCM when `sendPush: false`
- [ ] T036 [P] [US1] Write unit tests for `FcmService` in `apps/api/src/notification/tests/fcm.service.spec.ts`:
  - `onModuleInit` — Firebase not initialized when `FIREBASE_SERVICE_ACCOUNT_JSON` absent; initialized when present
  - `sendMulticast` — returns silently when Firebase not initialized; returns silently when no device tokens for given employee IDs; calls `sendEachForMulticast` with correct payload; updates `last_used_at` on successful token responses; logs failures without throwing

**Checkpoint**: Admin can broadcast; fan-out runs async; FCM dispatched when configured.

---

## Phase 4: User Story 2 — Admin Broadcast History & Stats (P2)

**Goal**: Admin can list broadcast history with filters/pagination and view detail with `read_count`/`unread_count`.

**Independent Test**: `GET /api/v1/admin/notifications` returns paginated list; `GET /api/v1/admin/notifications/:id` returns notification with correct `read_count` and `unread_count` computed from `notification_reads`.

- [ ] T022 [US2] Add `findAll(query)` and `findById(id)` to `NotificationBroadcastService` in `apps/api/src/notification/notification-broadcast.service.ts`:
  - `findAll` — filter by `search` (title/body contains, case-insensitive), `type`, `target_type`; sort; paginate; include `sender`
  - `findById` — throw `NotFoundException` if not found; include `sender`; compute `read_count` (`count where read_at IS NOT NULL`) and `unread_count` (`count where read_at IS NULL`) from `notification_reads`
- [ ] T023 [US2] Add admin read endpoints to `NotificationController` in `apps/api/src/notification/notification.controller.ts`:
  - `GET /` — `@Permissions(NOTIFICATIONS_VIEW)`; validate via `QueryNotificationSchema`; return paginated list
  - `GET /:id` — `@Permissions(NOTIFICATIONS_VIEW)`; `ParseUUIDPipe`; return detail with stats
- [ ] T024 [US2] Add tests for `findAll` and `findById` to `apps/api/src/notification/tests/notification-broadcast.service.spec.ts`:
  - `findAll` — returns paginated meta; applies search/type/target_type filters
  - `findById` — throws `NotFoundException` when not found; returns correct `read_count` + `unread_count`

**Checkpoint**: Admin broadcast history and stats fully functional.

---

## Phase 5: User Story 3 — Employee Notifications (P2)

**Goal**: Employee can list their notifications (filtered, paginated), mark single as read (idempotent), mark all as read, and get unread badge count.

**Independent Test**: Employee A's `GET /api/v1/employee/notifications` returns only their own records; `PATCH .../read` sets `read_at`; re-marking read is idempotent; `GET .../unread-count` reflects current state.

- [ ] T025 [US3] Create `NotificationService` in `apps/api/src/notification/notification.service.ts`:
  - `findAll(employeeId, query)` — filter `notification_reads` by `employee_id`; optionally filter by `is_read` (`read_at IS NULL` vs `IS NOT NULL`); filter by `type` via join to `notification`; paginate newest-first; include nested `notification` data
  - `markRead(employeeId, notificationReadId)` — find record; throw `NotFoundException` if `employee_id != employeeId` (isolation); if already read, return as-is (idempotent); `update({ read_at: new Date() })`
  - `markAllRead(employeeId)` — `updateMany({ where: { employeeId, readAt: null }, data: { readAt: new Date() } })`
  - `unreadCount(employeeId)` — `count({ where: { employeeId, readAt: null } })`
- [ ] T026 [US3] Create `apps/api/src/notification/serializers/notification-read.serializer.ts` — serialize `NotificationRead` with nested `notification: { id, title, body, type, data }`; include `is_read` boolean (`readAt !== null`); `read_at` as ISO string or null
- [ ] T027 [US3] Create `NotificationEmployeeController` in `apps/api/src/notification/notification-employee.controller.ts`:
  - `@Controller('employee/notifications')` + `@UseGuards(EmployeeGuard)`
  - Declare routes in this order to avoid NestJS catch-all conflicts:
    1. `GET /unread-count` — returns `{ unread_count: N }`
    2. `PATCH /read-all` — marks all unread; returns `{ message: "All notifications marked as read" }`
    3. `GET /` — paginated list via `QueryEmployeeNotificationSchema`
    4. `PATCH /:id/read` — mark single; `ParseUUIDPipe` on `id`
- [ ] T028 [US3] Write unit tests for `NotificationService` in `apps/api/src/notification/tests/notification.service.spec.ts`:
  - `findAll` — returns only records for the authenticated employee; `is_read=false` returns only unread
  - `markRead` — throws `NotFoundException` when record belongs to different employee; returns existing record unchanged when already read (idempotent); sets `read_at` on unread record
  - `markAllRead` — calls `updateMany` with correct `where` clause
  - `unreadCount` — returns correct count

**Checkpoint**: Employee notification flow fully functional with isolation enforced.

---

## Phase 6: User Story 4 — Device Token Management (P3)

**Goal**: Employee can register/update their FCM device token per platform; remove it; stale tokens are auto-cleaned by daily cron.

**Independent Test**: `POST /employee/device-tokens` with same platform twice — second call overwrites first (upsert); `DELETE /employee/device-tokens?platform=android` removes token; `DELETE` with unregistered platform returns 404; daily cron deletes tokens older than 90 days.

- [ ] T029 [US4] Create `DeviceTokenService` in `apps/api/src/notification/device-token.service.ts`:
  - `register(employeeId, dto)` — `prisma.deviceToken.upsert({ where: { employeeId_platform: { employeeId, platform: dto.platform } }, create: { ... }, update: { token: dto.token, updatedAt: new Date() } })`
  - `remove(employeeId, platform)` — find token; throw `NotFoundException` if not found; hard delete
  - `cleanupStaleTokens()` — `@Cron('0 3 * * *')`; `deleteMany({ where: { OR: [ { lastUsedAt: { lt: ninetyDaysAgo } }, { lastUsedAt: null, createdAt: { lt: ninetyDaysAgo } } ] } })`
- [ ] T030 [US4] Create `apps/api/src/notification/serializers/device-token.serializer.ts` — serialize `DeviceToken`: `{ id, platform, created_at }`
- [ ] T031 [US4] Create `DeviceTokenController` in `apps/api/src/notification/device-token.controller.ts`:
  - `@Controller('employee/device-tokens')` + `@UseGuards(EmployeeGuard)`
  - `POST /` — `@HttpCode(201)`; validate body via `RegisterDeviceTokenSchema`; extract `@CurrentUser()` for `employeeId`; call `deviceTokenService.register()`; return serialized token
  - `DELETE /` — `@HttpCode(204)`; validate `?platform` via `QueryDeviceTokenSchema`; call `deviceTokenService.remove()`
- [ ] T032 [US4] Write unit tests for `DeviceTokenService` in `apps/api/src/notification/tests/device-token.service.spec.ts`:
  - `register` — calls `upsert` with correct composite key; second registration with same platform replaces token
  - `remove` — throws `NotFoundException` when no token for platform; calls `delete` on found record
  - `cleanupStaleTokens` — calls `deleteMany` with correct date threshold; handles `lastUsedAt: null` case

**Checkpoint**: FCM device token lifecycle fully managed.

---

## Phase 7: Polish & Wiring

**Purpose**: Module wiring, AppModule registration, and final validation.

- [ ] T033 Create `NotificationModule` in `apps/api/src/notification/notification.module.ts` — declare controllers (`NotificationController`, `NotificationEmployeeController`, `DeviceTokenController`); provide services (`NotificationBroadcastService`, `NotificationService`, `DeviceTokenService`, `FcmService`); import `PrismaModule`
- [ ] T034 Import `NotificationModule` in `apps/api/src/app.module.ts`
- [ ] T035 Run full test suite: `pnpm --filter @hrm/api test -- --testPathPattern="notification" --no-coverage` — confirm all tests pass

---

## Dependencies & Execution Order

### Phase Dependencies
- **Phase 1 (Setup)**: No dependencies — start immediately
- **Phase 2 (Foundation)**: Depends on Phase 1 — BLOCKS all user stories
- **Phase 3 (US1)**: Depends on Phase 2
- **Phase 4 (US2)**: Depends on Phase 3 (needs `NotificationBroadcastService` + `NotificationController` to extend)
- **Phase 5 (US3)**: Depends on Phase 2 — independent of US1/US2
- **Phase 6 (US4)**: Depends on Phase 2 — independent of US1/US2/US3
- **Phase 7 (Polish)**: Depends on all phases complete

### Parallel Opportunities

```
Phase 1 complete
    ↓
Phase 2 — T003→T004→T005→T006 sequential; T008–T015 fully parallel
    ↓
Phase 3 (US1) + Phase 5 (US3) + Phase 6 (US4) can start in parallel
Phase 4 (US2) starts after Phase 3
    ↓
Phase 7 (wiring)
```

### Route Ordering (NestJS Catch-all Prevention)
In `NotificationEmployeeController`, declare routes in this strict order:
1. `GET /unread-count` — before `/:id/read`
2. `PATCH /read-all` — before `/:id/read`
3. `GET /` — paginated list
4. `PATCH /:id/read` — last among notification routes

---

## Implementation Strategy

### MVP (US1 only — Phases 1–3)
1. Phase 1: Install firebase-admin
2. Phase 2: Schema + DTOs + types
3. Phase 3: FcmService + BroadcastService + POST /broadcast + tests
4. **Validate**: Broadcast creates notification; fan-out populates notification_reads

### Full Delivery Order
Phase 1 → Phase 2 → Phase 3 → Phase 4 → Phase 5 → Phase 6 → Phase 7

---

## Notes
- [P] tasks operate on different files with no shared dependencies
- `handleFanOut` uses `@OnEvent('notification.broadcast')` — EventEmitterModule is already globally registered in AppModule
- `FcmService` uses `onModuleInit` lifecycle hook — no constructor initialization
- `DeviceTokenService` uses `@Cron` — `ScheduleModule` is already installed; verify it's registered in AppModule
- `DELETE /device-tokens` reads platform from query param `?platform=android|ios` (not body)
- Total tasks: 36 | US1: 6 (incl. T036 FcmService tests) | US2: 3 | US3: 4 | US4: 4 | Foundation: 16 | Polish: 3
