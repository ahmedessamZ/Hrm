# Quickstart: M04 — Employee API

End-to-end verification steps for an engineer implementing or reviewing this feature. Assumes
M01–M03 are `complete` and the dev environment is bootstrapped per `CLAUDE.md` § Dev Environment.

---

## Prerequisites

```bash
# Ensure Postgres is running locally (Homebrew / Docker / DBngin — any will do)
psql -U postgres -c "SELECT 1" >/dev/null

# Ensure env is populated
cat apps/api/.env | grep DATABASE_URL
# expected: DATABASE_URL="postgresql://postgres:...@localhost:5432/hrm_dev"

# Ensure workspaces are wired up
pnpm -v   # ≥ 9
node -v   # ≥ 22
```

---

## 1. Apply the migration

```bash
cd apps/api

# Regenerate Prisma client + apply the M04 migration
pnpm prisma migrate dev --name m04_employee_and_storage

# Expected output:
#   Applying migration `<timestamp>_m04_employee_and_storage`
#   Generated Prisma Client (X.Y.Z)
```

Verify the new tables:
```bash
psql -U postgres -d hrm_dev -c "\dt"
# expected: departments, positions, files, and the existing employees (now 29 cols)
psql -U postgres -d hrm_dev -c "\d employees"
# confirm presence of department_id, position_id, avatar_id, etc.
```

## 2. Seed baseline data

```bash
# Admin + default RBAC seed already exists from M03 — re-run for M04 additions
pnpm db:seed

# Expected (relative to M04):
#   Seeded admin: admin@example.com (id: <uuid>)
#   Permissions seeded — 59 upserted
#   Roles seeded — 6 upserted
#   Seeded N role-permission mappings
#   Seeded demo department: Engineering (id: <uuid>)       ← new in M04
#   Seeded demo position: Backend Developer (id: <uuid>)   ← new in M04
```

## 3. Start the API

```bash
pnpm dev:api   # runs nest start --watch
# expected: Nest application successfully started on port 3001
```

In another terminal, health-check:
```bash
curl -s http://localhost:3001/api/v1/health | jq
# expected: { "status": true, "message": "OK", "data": { "status": "ok", ... } }
```

## 4. Admin login + create employee flow

```bash
# Login as admin to obtain cookie + bearer
ADMIN_TOKEN=$(curl -s -X POST http://localhost:3001/api/v1/auth/admin/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"<your-seed-password>"}' \
  | jq -r '.data.accessToken')

echo "Access token: $ADMIN_TOKEN"

# Resolve demo department + position UUIDs (from the seed output)
DEPT_ID=$(psql -U postgres -d hrm_dev -tAc "SELECT id FROM departments WHERE name='Engineering'")
POS_ID=$(psql -U postgres -d hrm_dev  -tAc "SELECT id FROM positions  WHERE name='Backend Developer'")

# Create first employee
curl -s -X POST http://localhost:3001/api/v1/admin/employees \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d "$(cat <<JSON
{
  "name": "Ahmed Essam",
  "email": "ahmed@company.com",
  "password": "tempPass123!",
  "phone": "+20123456789",
  "department_id": "$DEPT_ID",
  "position_id": "$POS_ID",
  "gender": "male",
  "level": "senior",
  "contract_type": "permanent",
  "company_date_of_joining": "2023-03-01"
}
JSON
)" | jq
```

Expected shape:
```json
{
  "status": true,
  "message": "Employee created successfully",
  "data": {
    "id": "...", "employee_id": "EMP-0001", "name": "Ahmed Essam", "email": "ahmed@company.com",
    "department": { "id": "...", "name": "Engineering" },
    "position":   { "id": "...", "name": "Backend Developer" },
    "manager": null,
    "level": "senior", "contract_type": "permanent", "status": "active",
    "avatar": null, "created_at": "...", "updated_at": "..."
  }
}
```

### Verify
- ID format: `EMP-0001` (fixed `EMP-` prefix, zero-padded 4-digit global sequence)
- Response envelope includes `status`, `message`, `data`
- No `password` leak in the response (serializer strips it)

## 5. Duplicate email → 409

```bash
curl -s -X POST http://localhost:3001/api/v1/admin/employees \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d "$(cat <<JSON
{ "name": "Dup Test", "email": "ahmed@company.com", "password": "x12345678",
  "phone": "+20111", "department_id": "$DEPT_ID", "position_id": "$POS_ID",
  "gender": "male", "level": "junior", "contract_type": "fulltime",
  "company_date_of_joining": "2024-01-01" }
JSON
)" | jq

# expected HTTP 409
# expected body: { "status": false, "message": "Email already exists", ... }
```

## 6. Paginated list + search

```bash
curl -s -H "Authorization: Bearer $ADMIN_TOKEN" \
  'http://localhost:3001/api/v1/admin/employees?search=ahmed&sort_by=name&sort_order=asc&page=1&per_page=10' \
  | jq
```

Expected:
```json
{
  "status": true,
  "message": "Employees retrieved successfully",
  "data": [ { "employee_id": "EMP-0001", "name": "Ahmed Essam", ... } ],
  "meta": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 }
}
```

## 7. Soft-delete → disappears from list

```bash
EMP_ID=$(psql -U postgres -d hrm_dev -tAc "SELECT id FROM employees WHERE employee_id='EMP-0001'")

curl -s -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" \
  "http://localhost:3001/api/v1/admin/employees/$EMP_ID" | jq
# expected: { "status": true, "message": "Employee deleted successfully", "data": null }

# Same query as step 6 → total should now be 0
curl -s -H "Authorization: Bearer $ADMIN_TOKEN" \
  'http://localhost:3001/api/v1/admin/employees?search=ahmed' | jq '.meta.total'
# expected: 0

# DB confirms soft delete
psql -U postgres -d hrm_dev -c "SELECT employee_id, deleted_at FROM employees WHERE employee_id='EMP-0001'"
# expected: deleted_at = <timestamp>
```

## 8. Email reuse blocked after soft delete

```bash
curl -s -X POST http://localhost:3001/api/v1/admin/employees \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d "$(cat <<JSON
{ "name": "Reuse Attempt", "email": "ahmed@company.com", "password": "x12345678",
  "phone": "+20111", "department_id": "$DEPT_ID", "position_id": "$POS_ID",
  "gender": "male", "level": "junior", "contract_type": "fulltime",
  "company_date_of_joining": "2024-01-01" }
JSON
)" | jq

# expected HTTP 409 — soft-deleted employees still reserve their email
```

## 9. Bulk import from CSV

Create a test CSV:
```bash
cat > /tmp/employees.csv <<CSV
name,email,phone,department_name,position_name,gender,contract_type,level,company_date_of_joining
Sara Khaled,sara@company.com,+20100000001,Engineering,Backend Developer,female,permanent,junior,2025-01-15
Omar Ali,omar@company.com,+20100000002,Engineering,Backend Developer,male,fulltime,mid,2024-06-01
bad-row,not-an-email,,Engineering,Backend Developer,male,permanent,junior,2024-06-01
CSV

curl -s -X POST http://localhost:3001/api/v1/admin/employees/import \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "file=@/tmp/employees.csv" | jq
```

Expected:
```json
{
  "status": true,
  "message": "Import completed",
  "data": {
    "imported": 2,
    "failed": 1,
    "errors": [
      { "row": 4, "field": "email", "message": "Invalid email format" }
    ]
  }
}
```

### Verify
- Two new employees created: `EMP-0002`, `EMP-0003` (global sequence continues past deleted `EMP-0001`)
- The bad row is listed in errors, not inserted

## 10. Employee self-service flow

```bash
# Login as one of the imported employees
EMP_TOKEN=$(curl -s -X POST http://localhost:3001/api/v1/auth/employee/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"sara@company.com","password":"<welcome-email-password>"}' \
  | jq -r '.data.accessToken')

# View own profile
curl -s -H "Authorization: Bearer $EMP_TOKEN" \
  http://localhost:3001/api/v1/employee/profile | jq

# Update whitelisted fields
curl -s -X PUT -H "Authorization: Bearer $EMP_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"phone":"+20123999999","personal_email":"sara.personal@gmail.com","status":"admin"}' \
  http://localhost:3001/api/v1/employee/profile | jq

# Verify: `status` was silently ignored (still "active"); phone + personal_email were updated
```

## 11. Avatar upload

```bash
# Create a small test image
curl -sL https://picsum.photos/256/256 -o /tmp/avatar.jpg

# Upload
curl -s -X POST -H "Authorization: Bearer $EMP_TOKEN" \
  -F "file=@/tmp/avatar.jpg" \
  http://localhost:3001/api/v1/employee/profile/avatar | jq
```

Expected:
```json
{
  "status": true,
  "message": "Avatar uploaded successfully",
  "data": {
    "id": "<uuid>",
    "url": "http://localhost:3001/uploads/avatars/<uuid>.jpg",
    "original_name": "avatar.jpg",
    "mime_type": "image/jpeg",
    "size": ...
  }
}
```

### Verify
- `uploads/avatars/` directory (local driver) contains the uploaded file
- Replacing the avatar (second upload) causes the previous file to be deleted from disk
- `employees.avatar_id` row reference is updated

## 12. Stubbed passthrough endpoints return empty

```bash
# Attendance: M06 not yet implemented → empty
curl -s -H "Authorization: Bearer $ADMIN_TOKEN" \
  "http://localhost:3001/api/v1/admin/employees/$EMP_ID/attendance" | jq
# expected: { "data": [], "meta": { "total": 0, ... } }

# Requests: M07 not yet implemented → empty
curl -s -H "Authorization: Bearer $ADMIN_TOKEN" \
  "http://localhost:3001/api/v1/admin/employees/$EMP_ID/requests" | jq
# expected: { "data": [], "meta": { "total": 0, ... } }
```

## 13. Run the test suite

```bash
# Unit tests (mocked Prisma)
pnpm --filter api test employee profile storage mail

# E2E tests (real Postgres — requires pnpm --filter api db:test:setup once)
pnpm --filter api test:e2e employee profile storage

# All green?
# expected: All suites passed — no pending, no failing
```

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Migration error "relation employees does not exist" | DB not initialized | `pnpm prisma migrate reset --force` |
| Migration error "cannot cast string to employee_status" | Existing non-enum data | `pnpm prisma migrate reset --force` in dev; for prod, the seed stub `status='active'` values already satisfy the cast |
| Login returns 401 | Seed admin password not matching `.env` | Re-run `pnpm db:seed` with the intended `SEED_ADMIN_PASSWORD` |
| `employee_id` not incrementing correctly | Advisory lock contention or stale MAX query | Check `employee-id.service.ts` advisory lock; ensure `$transaction` scope is correct |
| Avatar 404 after upload | Static serving disabled | Confirm `STORAGE_DRIVER=local` and `main.ts` registers `useStaticAssets` |
| Import fails with "Invalid mime type" | File saved as `application/octet-stream` | Re-export as `.xlsx` or `.csv` with explicit extension |
| Welcome email does not appear | `MAIL_DRIVER=noop` (default in dev) | Check server logs — dev mode prints the temp password to stdout |

---

## Done criteria

When all 13 steps pass end-to-end, flip `docs/STATUS.md` M04 row to `complete` with today's date and a note (e.g. "CRUD, import, profile, avatar, storage abstraction").
