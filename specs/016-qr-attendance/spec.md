# M16 — QR Attendance API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M06
**Required by:** —
**Plan gate:** all

---

## Spec

QR code-based attendance check-in system. HR admins generate time-limited QR codes that employees scan to check in, delegating to the existing attendance check-in logic from M06. QR codes expire after a configurable duration (default 10 hours, max 24 hours). This provides a physical-presence verification mechanism for office-based attendance. This is a PaaS module — no multi-tenancy, no feature flags.

---

## Clarifications

### Session 2026-04-27

- Q: Should the system allow multiple QR codes to be active simultaneously, or enforce a single active QR code at any given time? → A: Multiple concurrent active QR codes allowed (no enforcement at generation time)
- Q: Should the employee QR check-in endpoint have rate limiting to prevent abuse? → A: Per-employee rate limit on QR check-in (5 attempts per minute) using `@nestjs/throttler`
- Q: Should a deactivated QR code be reactivatable, or is deactivation permanent? → A: Deactivation is permanent (one-way) — no reactivation endpoint
- Q: Should QR-related events be persisted to a dedicated audit trail? → A: No dedicated audit trail — rely on request logging plus existing fields (`generated_by`, `created_at`, `is_active`, attendance records)
- Q: Should admins be able to permanently delete a QR code (hard delete), or is deactivation the only removal mechanism? → A: No DELETE endpoint — deactivation is the only removal path; QR records are retained indefinitely
- Implementation note: Per-employee throttling is not feasible — `ThrottlerGuard` runs before `JwtAuthGuard` in the global APP_GUARD chain (see app.module.ts), so `req.user` is not available at throttle time. Rate limiting uses per-IP keying via `@Throttle({ default: { limit: 5, ttl: 60_000 } })` on the check-in endpoint.

---

## Scope

### In scope
- Admin: generate QR code with configurable expiration
- Admin: list QR codes (active and expired) with pagination
- Admin: view QR code detail
- Admin: deactivate/revoke a QR code
- Employee: scan QR code to check in (validates QR, then delegates to M06 check-in logic)
- QR code expiration enforcement
- QR code uniqueness (crypto-random code string)

### Out of scope
- QR code for check-out (only check-in supported)
- Location-based validation (geofencing)
- QR code image generation (frontend handles rendering from the code string)
- Offline QR scanning
- Multiple QR codes per department/location
- QR code usage tracking (how many employees used a specific QR)
- Dedicated audit trail table for QR events (request logging via `LoggingInterceptor` plus existing fields covers traceability)
- Hard delete of QR codes (no `DELETE` endpoint — deactivation is the only removal mechanism; records are retained indefinitely)

---

## Database Tables

### Prisma Schema

```prisma
model QrCode {
  id            String    @id @db.Uuid
  code          String    @unique @db.VarChar(64)
  generated_by  String    @db.Uuid
  expires_at    DateTime  @db.Timestamptz
  is_active     Boolean   @default(true)
  created_at    DateTime  @default(now()) @db.Timestamptz

  generator     Admin     @relation(fields: [generated_by], references: [id])

  @@index([code])
  @@index([is_active, expires_at])
  @@map("qr_codes")
}
```

---

## API Endpoints

### Admin Endpoints (guards: `JwtAuthGuard`, `AdminGuard`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/qr-codes` | List QR codes (paginated) |
| POST | `/api/v1/admin/qr-codes` | Generate a new QR code |
| GET | `/api/v1/admin/qr-codes/:id` | View QR code detail |
| PATCH | `/api/v1/admin/qr-codes/:id/deactivate` | Deactivate a QR code |

#### Admin Query Parameters (GET list)

`?is_active=true&is_expired=false&sort_by=created_at&sort_order=desc&page=1&limit=15`

- `is_active` — boolean filter on `is_active` field
- `is_expired` — boolean: `true` = `expires_at < now()`, `false` = `expires_at >= now()`
- `sort_by` — one of: `created_at`, `expires_at` (default: `created_at`)
- `sort_order` — `asc` or `desc` (default: `desc`)
- `page` — page number (default: 1)
- `limit` — items per page (default: 15, max: 100)

### Employee Endpoints (guards: `JwtAuthGuard`, `EmployeeGuard`)

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/employee/attendance/qr-check-in` | Scan QR code to check in |

---

## Resource Shapes

### QrCodeResource (Admin)

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "code": "a1b2c3d4e5f67890abcdef1234567890",
  "generated_by": {
    "id": "660e8400-e29b-41d4-a716-446655440001",
    "name": "HR Manager"
  },
  "expires_at": "2026-04-05T18:00:00.000Z",
  "is_active": true,
  "is_expired": false,
  "created_at": "2026-04-05T08:00:00.000Z"
}
```

### QR Check-in Response (Employee)

```json
{
  "status": true,
  "message": "Checked in successfully via QR code",
  "data": {
    "attendance_id": "770e8400-e29b-41d4-a716-446655440002",
    "check_in_time": "09:12:00",
    "late_minutes": 12,
    "is_late": true
  }
}
```

---

## Validation Rules

### Generate QR Code (`GenerateQrCodeDto`)

| Field | Rules |
|---|---|
| `expires_in_hours` | optional, integer, min: 1, max: 24 (default: 10) |

### QR Check-in (`QrCheckInDto`)

| Field | Rules |
|---|---|
| `code` | required, string, maxLength: 64 |

---

## Business Rules

1. **Code generation:** Generate a cryptographically random 32-character hex string (using `crypto.randomBytes(16).toString('hex')`). Ensure uniqueness via the unique database constraint. Multiple active QR codes may exist concurrently — generation does not auto-deactivate or block on existing active codes.
2. **Expiration:** `expires_at = created_at + expires_in_hours`. Default is 10 hours, max is 24 hours.
3. **QR validation on check-in:**
   - QR code must exist in the database. Return 404 if not found.
   - QR code must be active (`is_active = true`). Return 410 Gone if deactivated.
   - QR code must not be expired (`expires_at > now()`). Return 410 Gone if expired.
4. **Check-in delegation:** After QR validation passes, delegate to the M06 `AttendanceService.checkIn()` method. All M06 check-in rules apply (no double check-in, work plan lookup, late minutes calculation).
5. **Deactivation:** Sets `is_active = false`. Idempotent — deactivating an already-deactivated QR code does not error. Deactivation is permanent (one-way) — there is no reactivation endpoint. Admins must generate a new QR code if a replacement is needed.
6. **Computed `is_expired`:** Not stored in DB. Computed at response time: `expires_at < now()`.
7. **Rate limiting:** Apply a rate limit of 5 attempts per minute on `POST /api/v1/employee/attendance/qr-check-in` using `@nestjs/throttler`. Keyed on **request IP** (not employee ID) because `ThrottlerGuard` runs before `JwtAuthGuard` in the global APP_GUARD chain, making `req.user` unavailable to the default tracker — see Clarification follow-up 2026-04-27. Exceeding the limit returns 429 via the existing exception filter.

---

## QR Check-in Flow

```
1. Employee submits QR code string
2. Look up QR code by `code` field
   → If not found: return 404 "QR code not found"
3. Check `is_active`
   → If false: return 410 "QR code has been deactivated"
4. Check `expires_at > now()`
   → If expired: return 410 "QR code has expired"
5. Delegate to AttendanceService.checkIn(employeeId)
   → If already checked in today: return 400 "Already checked in today"
   → If no work plan: return 400 "No work plan assigned"
6. Return check-in response with attendance details
```

---

## Frontend Pages

> Frontend QR generation (admin) and scanning (employee) are covered in the respective dashboard and portal UI modules. This module is backend only.

---

## Files to Create

### Backend (NestJS)

```
src/qr-code/qr-code.module.ts
src/qr-code/qr-code.service.ts
src/qr-code/qr-code.controller.ts              — Admin routes
src/qr-code/qr-attendance.controller.ts         — Employee route
src/qr-code/dto/generate-qr-code.dto.ts
src/qr-code/dto/qr-check-in.dto.ts
src/qr-code/dto/query-qr-code.dto.ts
src/qr-code/entities/qr-code.entity.ts
src/qr-code/qr-code.service.spec.ts
src/qr-code/qr-code.controller.spec.ts
src/qr-code/qr-attendance.controller.spec.ts
prisma/migrations/XXXXXX_create_qr_codes_table/migration.sql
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
| `src/attendance/attendance.service.ts` | Delegate actual check-in logic (M06) |
| `prisma/schema.prisma` | Add QrCode model |

---

## Implementation Steps

1. Add `QrCode` model to Prisma schema with unique code and indexes
2. Run `prisma migrate dev` to generate migration
3. Create `GenerateQrCodeDto`, `QrCheckInDto`, `QueryQrCodeDto` with Zod schemas from @hrm/dto
4. Create `QrCodeService` with methods: generate, findAll, findById, deactivate, validateAndCheckIn
5. Implement code generation using `crypto.randomBytes(16).toString('hex')`
6. Implement expiration calculation: `created_at + expires_in_hours`
7. Implement QR validation: existence check, active check, expiry check
8. Implement check-in delegation: call `AttendanceService.checkIn()` from M06
9. Create `QrCodeController` (admin) — list, generate, detail, deactivate
10. Create `QrAttendanceController` (employee) — QR check-in endpoint
11. Create `QrCodeModule` with controllers, service, and AttendanceModule import
12. Register module in `AppModule`
13. Write unit tests for `QrCodeService` (generation, validation, expiry, deactivation)
14. Write e2e tests for admin endpoints: generate, list with filters, detail, deactivate, 401, 403
15. Write e2e tests for employee QR check-in: success, expired code 410, deactivated code 410, not found 404, already checked in 400

---

## Acceptance Criteria

- [ ] `POST /api/v1/admin/qr-codes` generates a QR code with unique 32-char hex string
- [ ] `POST /api/v1/admin/qr-codes` sets `expires_at` based on `expires_in_hours` (default: 10)
- [ ] `POST /api/v1/admin/qr-codes` returns 422 if `expires_in_hours` exceeds 24
- [ ] `POST /api/v1/admin/qr-codes` returns 422 if `expires_in_hours` is less than 1
- [ ] `GET /api/v1/admin/qr-codes` returns paginated list with filters
- [ ] `GET /api/v1/admin/qr-codes?is_active=true` returns only active QR codes
- [ ] `GET /api/v1/admin/qr-codes?is_expired=true` returns only expired QR codes
- [ ] `GET /api/v1/admin/qr-codes/:id` returns QR code detail with computed `is_expired`
- [ ] `PATCH /api/v1/admin/qr-codes/:id/deactivate` sets `is_active = false`
- [ ] `PATCH /api/v1/admin/qr-codes/:id/deactivate` is idempotent (no error on already-deactivated)
- [ ] `POST /api/v1/employee/attendance/qr-check-in` validates QR code and creates attendance record
- [ ] `POST /api/v1/employee/attendance/qr-check-in` returns attendance details (check_in_time, late_minutes, is_late)
- [ ] `POST /api/v1/employee/attendance/qr-check-in` returns 404 for non-existent QR code
- [ ] `POST /api/v1/employee/attendance/qr-check-in` returns 410 for deactivated QR code
- [ ] `POST /api/v1/employee/attendance/qr-check-in` returns 410 for expired QR code
- [ ] `POST /api/v1/employee/attendance/qr-check-in` returns 400 if employee already checked in today
- [ ] `POST /api/v1/employee/attendance/qr-check-in` returns 400 if employee has no work plan assigned
- [ ] QR check-in correctly delegates to M06 attendance check-in logic (late minutes calculated from work plan)
- [ ] Generated QR codes use cryptographically secure random values
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests to admin endpoints return 403
- [ ] Non-employee requests to employee endpoint return 403
- [ ] Validation errors return 422 with field-level messages in `{ status: false, message, errors }` format
- [ ] `POST /api/v1/employee/attendance/qr-check-in` returns 429 when an employee exceeds 5 attempts per minute
- [ ] All endpoints have unit and e2e tests covering: success, 401, 403, 404, 410, 422, 429 (employee QR check-in only for 429)

---

## Log

| Date | Event | Notes |
|---|---|---|
| 2026-05-12 | Frontend added | Admin QR code management page built: `app/[locale]/(dashboard)/qr-codes/` (page + client), `QrCodeTable`, `QrCodeDialog` (generates QR + renders SVG via `qrcode.react`). API client `lib/api/dashboard/qrCodes.ts`, hooks `lib/hooks/dashboard/useQrCodes.ts`. Nav link `qr_codes` added to `operations` group in `nav-links.ts`. i18n keys `qrCodes.*` added en+ar. |
