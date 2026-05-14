# M10 Asset API — Quickstart & Manual Verification

Smoke-test script for humans (and for reviewers sanity-checking a deploy). Covers one success and one failure path per endpoint. Assumes the API is running at `http://localhost:3000`, a seeded admin exists, and a seeded employee exists.

## Prerequisites

1. `pnpm dev` is running (or `pnpm --filter api dev`).
2. You have credentials for a seeded admin and a seeded employee.
3. `jq` and `curl` are available locally.

```bash
export API=http://localhost:3000/api/v1
export ADMIN_EMAIL=admin@example.com
export ADMIN_PASSWORD='...'
export EMP_EMAIL=employee@example.com
export EMP_PASSWORD='...'
```

## Step 1 — Log in as admin, capture the JWT cookie

```bash
curl -s -c /tmp/admin-cookies.txt -X POST "$API/auth/admin/login" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" | jq .
```

Expected: `{ "status": true, "message": "...", "data": { "access_token": "...", ... } }` and a `hrm_access_token` cookie persisted in `/tmp/admin-cookies.txt`.

## Step 2 — Create an asset

```bash
curl -s -b /tmp/admin-cookies.txt -X POST "$API/admin/assets" \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "MacBook Pro 14",
    "description": "M3 Pro chip, 18GB RAM, 512GB SSD",
    "serial_number": "SMOKE-TEST-001",
    "category": "Laptop",
    "brand": "Apple",
    "model": "MacBook Pro 14-inch M3 Pro",
    "location": "Office A - Floor 2",
    "warranty_months": 24,
    "condition": "excellent",
    "purchase_date": "2026-04-01",
    "purchase_cost": 2499.99
  }' | jq .
```

Expected: `201`, `data.asset_id` is `"AST000001"` (or next sequence value), `data.status` is `"available"`, `data.warranty_expires_at` is `"2028-04-01"` (auto-derived). Capture `data.id` as `$ASSET_ID`.

```bash
export ASSET_ID=<id from previous response>
```

**Duplicate serial failure path:** re-run the same POST body → expect `409` with `message` about duplicate `serial_number`.

## Step 3 — List assets, then filter

```bash
curl -s -b /tmp/admin-cookies.txt "$API/admin/assets?page=1&limit=15" | jq .
curl -s -b /tmp/admin-cookies.txt "$API/admin/assets?search=macbook&status=available" | jq .
```

Expected: `data` is an array, `meta.total >= 1`, `meta.page = 1`. The filtered query returns only matching rows.

## Step 4 — View asset detail

```bash
curl -s -b /tmp/admin-cookies.txt "$API/admin/assets/$ASSET_ID" | jq .
```

Expected: `200`, full `AdminAssetResource`.

**Not-found failure path:** substitute a random UUID → expect `404`.

## Step 5 — Update asset; verify warranty recalculates

```bash
# Change purchase_date — warranty_expires_at should auto-recalculate
curl -s -b /tmp/admin-cookies.txt -X PATCH "$API/admin/assets/$ASSET_ID" \
  -H 'Content-Type: application/json' \
  -d '{ "purchase_date": "2025-10-01" }' | jq '.data | {purchase_date, warranty_months, warranty_expires_at}'
```

Expected: `warranty_expires_at` moves to `"2027-10-01"` (purchase_date + 24 months).

```bash
# Explicit warranty_expires_at overrides the auto-calc
curl -s -b /tmp/admin-cookies.txt -X PATCH "$API/admin/assets/$ASSET_ID" \
  -H 'Content-Type: application/json' \
  -d '{ "warranty_months": 36, "warranty_expires_at": "2030-01-01" }' \
  | jq '.data | {warranty_months, warranty_expires_at}'
```

Expected: `warranty_months = 36`, `warranty_expires_at = "2030-01-01"` (explicit wins).

**Status=assigned rejection:** attempt to PATCH `"status": "assigned"` → expect `422`.

## Step 6 — Assign asset to an employee

Find an employee id first:

```bash
curl -s -b /tmp/admin-cookies.txt "$API/admin/employees?limit=1" | jq '.data[0].id'
export EMPLOYEE_ID=<that uuid>
```

Assign:

```bash
curl -s -b /tmp/admin-cookies.txt -X POST "$API/admin/assets/$ASSET_ID/assign" \
  -H 'Content-Type: application/json' \
  -d "{\"employee_id\":\"$EMPLOYEE_ID\"}" | jq '.data | {id, status, assigned_to, assigned_at}'
```

Expected: `200`, `status = "assigned"`, `assigned_to.id = $EMPLOYEE_ID`, `assigned_at` set.

**Conflict path (already assigned):** run the same POST again → expect `409`.

**Non-existent employee:** POST with `employee_id = <random UUID>` against a reset asset → expect `404`.

## Step 7 — Return the asset

```bash
curl -s -b /tmp/admin-cookies.txt -X POST "$API/admin/assets/$ASSET_ID/return" \
  | jq '.data | {status, assigned_to, assigned_at}'
```

Expected: `200`, `status = "available"`, `assigned_to = null`, `assigned_at = null`.

**Conflict path (return-when-not-assigned):** run the same POST again → expect `409`.

## Step 8 — Employee-side view (after re-assigning)

Re-assign the asset to `$EMPLOYEE_ID` (step 6 again), then:

```bash
curl -s -c /tmp/emp-cookies.txt -X POST "$API/auth/employee/login" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMP_EMAIL\",\"password\":\"$EMP_PASSWORD\"}" > /dev/null

curl -s -b /tmp/emp-cookies.txt "$API/employee/assets" | jq .
```

Expected: `200`, `data[0]` is the slim `EmployeeAssetResource` — includes `name`, `serial_number`, `category`, `condition`, `assigned_at`; does NOT include `purchase_cost`, `status`, `is_active`, or `assigned_to`.

**403 path:** `curl -b /tmp/admin-cookies.txt "$API/employee/assets"` → expect `403` (admin user cannot hit the employee endpoint).

## Step 9 — Soft-delete

First, return the asset (Step 7) so it's `available`. Then:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -b /tmp/admin-cookies.txt -X DELETE "$API/admin/assets/$ASSET_ID"
```

Expected: `204`.

```bash
# The asset is now invisible to the list
curl -s -b /tmp/admin-cookies.txt "$API/admin/assets?search=SMOKE-TEST-001" | jq '.meta.total'
# Expect: 0

# Direct lookup 404s because is_active = false
curl -s -o /dev/null -w '%{http_code}\n' -b /tmp/admin-cookies.txt "$API/admin/assets/$ASSET_ID"
# Expect: 404

# PATCH on soft-deleted row also 404s
curl -s -o /dev/null -w '%{http_code}\n' -b /tmp/admin-cookies.txt -X PATCH "$API/admin/assets/$ASSET_ID" \
  -H 'Content-Type: application/json' -d '{"name":"nope"}'
# Expect: 404
```

## Step 10 — Retirement round-trip (Q3 ratified reversibility)

Create a new asset, retire it, then recommission:

```bash
# Create
curl -s -b /tmp/admin-cookies.txt -X POST "$API/admin/assets" -H 'Content-Type: application/json' -d '{
  "name":"Old Laptop", "serial_number":"OLD-001", "category":"Laptop", "condition":"fair"
}' | jq '.data.id'
export OLD_ID=<that id>

# Retire via PATCH
curl -s -b /tmp/admin-cookies.txt -X PATCH "$API/admin/assets/$OLD_ID" \
  -H 'Content-Type: application/json' -d '{"status":"retired"}' | jq '.data.status'
# Expect: "retired"

# Retired → available (allowed)
curl -s -b /tmp/admin-cookies.txt -X PATCH "$API/admin/assets/$OLD_ID" \
  -H 'Content-Type: application/json' -d '{"status":"available"}' | jq '.data.status'
# Expect: "available"

# Retired → under_repair (NOT allowed directly) — retire again first
curl -s -b /tmp/admin-cookies.txt -X PATCH "$API/admin/assets/$OLD_ID" \
  -H 'Content-Type: application/json' -d '{"status":"retired"}' > /dev/null
curl -s -o /dev/null -w '%{http_code}\n' -b /tmp/admin-cookies.txt -X PATCH "$API/admin/assets/$OLD_ID" \
  -H 'Content-Type: application/json' -d '{"status":"under_repair"}'
# Expect: 409
```

## Cleanup

```bash
# Soft-delete the test assets (only if status is available/retired)
# Then remove any remaining test rows via a direct DB statement if needed.
```

## What "pass" means

All `Expected` lines match. In particular:

- Step 2's `asset_id` starts with `AST` and has a 6-digit numeric suffix.
- Step 5 shows warranty moving with `purchase_date` AND shows explicit override winning.
- Step 6's "already assigned" path returns 409 (not a silent double-write).
- Step 9's `DELETE` is idempotent in spirit — the row survives at the DB level (verify via `psql` if curious).
- Step 10 exercises the Q3 ratified `retired → available` transition.
