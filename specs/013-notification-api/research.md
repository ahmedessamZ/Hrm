# M13 — Research Notes

## Decision 1: FCM Integration Strategy
- **Decision:** Real FCM with graceful fallback via `firebase-admin` SDK. If `FIREBASE_SERVICE_ACCOUNT_JSON` env var is absent, `FcmService` skips push silently.
- **Rationale:** Keeps production-ready path without blocking local dev. Consistent with how `StorageService` handles local/S3 fallback.
- **Package:** `firebase-admin` — install as a new dependency in `apps/api`.

## Decision 2: Fan-out Architecture
- **Decision:** HTTP request creates `Notification` record and emits `notification.broadcast` event via `@nestjs/event-emitter` (already installed + registered globally). Event listener handles `createMany notification_reads` + `recipients_count` update + FCM dispatch inside a Prisma transaction.
- **Rationale:** Decouples HTTP latency from fan-out cost. No Redis/Bull needed. `@nestjs/event-emitter` is already a project dependency and `EventEmitterModule.forRoot()` is registered in `AppModule`.
- **Tradeoff:** In-process async — if the process crashes mid-fan-out, records are partially created. Acceptable for PaaS single-tenant at current scale.

## Decision 3: Empty Broadcast Guard
- **Decision:** Synchronously resolve the target employee list before creating the `Notification` record. Return 422 if list is empty. Fan-out runs async after that check passes.
- **Rationale:** Gives HR immediate feedback. Prevents silent 0-recipient broadcasts.

## Decision 4: Stale Token Cleanup
- **Decision:** `@Cron('0 3 * * *')` — runs daily at 3am, deletes `DeviceToken` records where `last_used_at < now() - 90 days` OR (`last_used_at IS NULL` AND `created_at < now() - 90 days`).
- **Rationale:** Owned by this module. Deferring causes FCM to attempt delivery to stale tokens.

## Decision 5: DELETE device-tokens interface
- **Decision:** Query param — `DELETE /api/v1/employee/device-tokens?platform=android|ios`.
- **Rationale:** HTTP DELETE with a body is not universally supported. Query param is idiomatic for single-value filters.

## Existing Infrastructure Confirmed
- `EventEmitterModule.forRoot()` — registered globally in `AppModule`
- `EmployeeGuard` — exists at `src/common/guards/employee.guard.ts`
- `AdminGuard` — exists at `src/common/guards/admin.guard.ts`
- `CurrentUser` decorator — exists at `src/common/decorators/current-user.decorator.ts`
- `PermissionsGuard` — exists, wired to `PERMISSIONS.NOTIFICATIONS_VIEW/SEND/MANAGE`
- `Admin` model — has `id`, `name` fields (needed for `sent_by` relation)
- `@nestjs/schedule` — already installed (needed for `@Cron`)
