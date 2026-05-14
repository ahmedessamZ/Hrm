# Quickstart — M16 QR Attendance API

Local bring-up and manual verification of the QR Attendance module. Assumes a working HRM monorepo checkout with PostgreSQL 15 running locally and the API env file at `apps/api/.env`.

---

## 1. Prerequisites

- PostgreSQL 15 on port 5432, with a database matching `DATABASE_URL` in `apps/api/.env`.
- M02 (Auth), M03 (RBAC), M04 (Employee), M05 (Department), and M06 (Attendance) are migrated and seeded — `pnpm --filter api prisma migrate deploy` is up to date with everything before M16.
- At least one seeded `Admin` and one seeded `Employee` whose `Employee` has an active `WorkPlan` assignment (M06 requirement — without a work plan, check-in throws `BadRequestException("No work plan assigned")`).
- `pnpm install` has been run at the repo root.

---

## 2. Apply the M16 migration

```bash
pnpm --filter api prisma migrate dev --name m16_qr_codes
```

After it completes, verify the table and indexes exist:

```bash
psql "$DATABASE_URL" -c "\d qr_codes"
```

Expect to see the `qr_codes` table with columns `id`, `code`, `generated_by`, `expires_at`, `is_active`, `created_at`; a unique index on `code`; and a composite index on `(is_active, expires_at)`.

---

## 3. Start the API

```bash
pnpm --filter api dev
```

The API listens on `http://localhost:3001` (per repo convention — adjust if your `.env` says otherwise).

---

## 4. Log in as an admin (get a cookie)

```bash
curl -c admin-cookies.txt -X POST http://localhost:3001/api/v1/auth/admin/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"password"}'
```

---

## 5. Generate a QR code (default 10-hour TTL)

```bash
curl -b admin-cookies.txt -X POST http://localhost:3001/api/v1/admin/qr-codes \
  -H 'Content-Type: application/json' \
  -d '{}'
```

Expected envelope:

```json
{
  "status": true,
  "message": "QR code generated",
  "data": {
    "id": "...",
    "code": "a1b2c3d4...",
    "generated_by": { "id": "...", "name": "..." },
    "expires_at": "2026-04-27T18:00:00.000Z",
    "is_active": true,
    "is_expired": false,
    "created_at": "2026-04-27T08:00:00.000Z"
  }
}
```

Save the `code` for step 8.

---

## 6. Generate a custom-TTL QR code (validation: max 24)

```bash
# OK — 8 hours
curl -b admin-cookies.txt -X POST http://localhost:3001/api/v1/admin/qr-codes \
  -H 'Content-Type: application/json' \
  -d '{"expires_in_hours": 8}'

# 422 — out of bounds
curl -b admin-cookies.txt -X POST http://localhost:3001/api/v1/admin/qr-codes \
  -H 'Content-Type: application/json' \
  -d '{"expires_in_hours": 30}'
```

The second request returns:

```json
{
  "status": false,
  "message": "Validation failed",
  "errors": { "expires_in_hours": ["Number must be less than or equal to 24"] }
}
```

---

## 7. List QR codes with filters

```bash
# All
curl -b admin-cookies.txt 'http://localhost:3001/api/v1/admin/qr-codes?page=1&limit=15'

# Only active and not expired
curl -b admin-cookies.txt 'http://localhost:3001/api/v1/admin/qr-codes?is_active=true&is_expired=false'

# Sort by expires_at ascending
curl -b admin-cookies.txt 'http://localhost:3001/api/v1/admin/qr-codes?sort_by=expires_at&sort_order=asc'
```

The list response includes a `meta` block: `{ page, limit, total, totalPages }`.

---

## 8. Log in as an employee and check in via QR

```bash
curl -c emp-cookies.txt -X POST http://localhost:3001/api/v1/auth/employee/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"employee@example.com","password":"password"}'

# Use the code from step 5
curl -b emp-cookies.txt -X POST http://localhost:3001/api/v1/employee/attendance/qr-check-in \
  -H 'Content-Type: application/json' \
  -d '{"code":"a1b2c3d4..."}'
```

Expected envelope:

```json
{
  "status": true,
  "message": "Checked in successfully via QR code",
  "data": {
    "attendance_id": "...",
    "check_in_time": "09:12:00",
    "late_minutes": 12,
    "is_late": true
  }
}
```

Verify the row in M06's `attendance` table:

```bash
psql "$DATABASE_URL" -c "SELECT id, employee_id, date, check_in_time, late_minutes FROM attendance ORDER BY created_at DESC LIMIT 1;"
```

---

## 9. Verify error paths

### 9a. Already checked in (400)

Re-running the same `qr-check-in` request from step 8:

```json
{ "status": false, "message": "Already checked in today" }
```

### 9b. Wrong code (404)

```bash
curl -b emp-cookies.txt -X POST http://localhost:3001/api/v1/employee/attendance/qr-check-in \
  -H 'Content-Type: application/json' \
  -d '{"code":"nonexistent"}'
```

```json
{ "status": false, "message": "QR code not found" }
```

### 9c. Deactivated code (410)

Deactivate the code from step 5, then scan it from a fresh employee:

```bash
QR_ID="<id from step 5>"
curl -b admin-cookies.txt -X PATCH "http://localhost:3001/api/v1/admin/qr-codes/$QR_ID/deactivate"

# Idempotent — calling again still returns 200 with is_active: false
curl -b admin-cookies.txt -X PATCH "http://localhost:3001/api/v1/admin/qr-codes/$QR_ID/deactivate"

# Now scanning returns 410
curl -b emp-cookies.txt -X POST http://localhost:3001/api/v1/employee/attendance/qr-check-in \
  -H 'Content-Type: application/json' \
  -d "{\"code\":\"<code from step 5>\"}"
```

```json
{ "status": false, "message": "QR code has been deactivated" }
```

### 9d. Expired code (410)

Generate a 1-hour code, fast-forward time in PG (or wait an hour), then scan:

```bash
# Manually expire a row for testing:
psql "$DATABASE_URL" -c "UPDATE qr_codes SET expires_at = NOW() - INTERVAL '1 minute' WHERE code = '<code>';"

curl -b emp-cookies.txt -X POST http://localhost:3001/api/v1/employee/attendance/qr-check-in \
  -H 'Content-Type: application/json' \
  -d '{"code":"<code>"}'
```

```json
{ "status": false, "message": "QR code has expired" }
```

### 9e. Rate limit (429)

Send 6 requests in under a minute from the same IP. The 6th returns 429.

### 9f. Wrong user type (403)

Hit `POST /admin/qr-codes` with employee cookies → 403 "Admin access required".
Hit `POST /employee/attendance/qr-check-in` with admin cookies → 403 "Employee access required".

### 9g. Unauthenticated (401)

Drop the cookie file → 401 "Unauthorized".

---

## 10. Run the unit tests

```bash
pnpm --filter api test --testPathPattern=qr-code
```

Expected: all `qr-code.service.spec.ts` cases pass (21 cases per plan §Task-Ready Test Coverage). Coverage covers all branching paths in `QrCodeService` plus the serializer's `is_expired` computation.

---

## 11. Pre-PR checklist

Per Constitution Principle I + the Development Workflow §5:

```bash
git diff origin/main -- CLAUDE.md
# Should be empty. If anything appears, run:
git checkout origin/main -- CLAUDE.md

pnpm --filter @hrm/types build
pnpm --filter @hrm/dto build
pnpm --filter api test
```

The PR description should mention:
- The five Clarifications from the 2026-04-27 session.
- The single migration file added (`m16_qr_codes`).
- The single cross-module edit (inverse `qrCodes QrCode[]` relation on `Admin`).
- The follow-up clarification recorded in research.md §R4 (per-IP throttling vs the original "per-employee" wording in Q2).
