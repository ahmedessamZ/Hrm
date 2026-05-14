# Quickstart — M11 Document API

Local bring-up and manual verification of the Document API module. Assumes a working HRM monorepo checkout with PostgreSQL 15 running locally and the API env file at `apps/api/.env`.

---

## 1. Prerequisites

- PostgreSQL 15 on port 5432, with a database matching `DATABASE_URL` in `apps/api/.env`.
- At least one seeded Admin and one seeded Employee (M02 + M04 must be migrated and seeded).
- `pnpm install` has been run at the repo root.

---

## 2. Apply the M11 migration

```bash
pnpm --filter api prisma migrate dev
```

This runs the `create_folders_and_documents` migration. After it completes, verify the partial unique index exists:

```bash
psql "$DATABASE_URL" -c "SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'folders';"
```

Expect to see `folders_parent_name_unique` with `WHERE (deleted_at IS NULL) NULLS NOT DISTINCT` in the definition.

---

## 3. Start the API

```bash
pnpm --filter api dev
```

The API listens on `http://localhost:3001` (per repo convention — adjust if your `.env` says otherwise).

---

## 4. Log in as an admin (get a cookie)

```bash
curl -c cookies.txt -X POST http://localhost:3001/api/v1/auth/admin/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"password"}'
```

---

## 5. Create a root folder

```bash
curl -b cookies.txt -X POST http://localhost:3001/api/v1/admin/folders \
  -H 'Content-Type: application/json' \
  -d '{"name":"HR Policies","color":"#1976D2"}'
```

Expected response envelope:

```json
{ "status": true, "message": "Folder created", "data": { "id": "<uuid>", "name": "HR Policies", "parent_id": null, ... } }
```

Note the `id` — call it `FOLDER_ID`.

## 5b. Collision check (should fail with 409)

```bash
curl -b cookies.txt -X POST http://localhost:3001/api/v1/admin/folders \
  -H 'Content-Type: application/json' \
  -d '{"name":"hr policies"}'
```

Expected: HTTP 409, `{ "status": false, "message": "Folder name already exists at this level", ... }`. Case-insensitive uniqueness.

---

## 6. Upload a document

```bash
curl -b cookies.txt -X POST http://localhost:3001/api/v1/admin/documents \
  -F "title=Handbook" \
  -F "folder_id=$FOLDER_ID" \
  -F "file=@/path/to/handbook.pdf"
```

Expected: 201, with `data.file.original_name = "handbook.pdf"` and `data.assigned_to = null` (shared with all).

Call the returned id `DOC_ID`.

## 6b. Size check (should fail with 422)

```bash
# Create a 21 MB file and attempt upload
dd if=/dev/urandom of=/tmp/big.pdf bs=1M count=21
curl -b cookies.txt -X POST http://localhost:3001/api/v1/admin/documents \
  -F "title=Big" \
  -F "file=@/tmp/big.pdf"
```

Expected: HTTP 422, errors include file size violation.

## 6c. MIME check (should fail with 422)

```bash
echo 'malicious' > /tmp/evil.sh
curl -b cookies.txt -X POST http://localhost:3001/api/v1/admin/documents \
  -F "title=Evil" \
  -F "file=@/tmp/evil.sh"
```

Expected: HTTP 422.

---

## 7. Soft-delete and restore

```bash
# Soft-delete
curl -b cookies.txt -X DELETE http://localhost:3001/api/v1/admin/documents/$DOC_ID
# → 204

# Default list no longer returns it
curl -b cookies.txt "http://localhost:3001/api/v1/admin/documents"
# → data: []

# Include deleted
curl -b cookies.txt "http://localhost:3001/api/v1/admin/documents?include_deleted=true"
# → data: [{ id, ..., deleted_at: "<timestamp>" }]

# Restore
curl -b cookies.txt -X POST http://localhost:3001/api/v1/admin/documents/$DOC_ID/restore
# → 200 with deleted_at: null
```

The file in storage is retained throughout — downloading the restored document returns the original bytes.

---

## 8. Verify folder-delete guard

```bash
# Create a doc inside FOLDER_ID, then try to delete the folder
curl -b cookies.txt -X DELETE http://localhost:3001/api/v1/admin/folders/$FOLDER_ID
```

Expected: HTTP 409 — folder is not empty. Note: even soft-deleted documents count (per spec §Business Rule 2). Verify by soft-deleting all contained documents then retrying — still 409.

---

## 9. Employee visibility check

### 9a. Login as an employee

```bash
curl -c employee_cookies.txt -X POST http://localhost:3001/api/v1/auth/employee/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"ahmed@example.com","password":"password"}'
```

### 9b. List documents (should see shared docs under non-private folders)

```bash
curl -b employee_cookies.txt "http://localhost:3001/api/v1/employee/documents"
```

Expected: simplified DocumentResource shape — no `assigned_to`, `is_private`, `created_by`, `last_accessed_at`, or `deleted_at` keys.

### 9c. Mark the folder private (as admin) and re-verify

```bash
curl -b cookies.txt -X PATCH http://localhost:3001/api/v1/admin/folders/$FOLDER_ID \
  -H 'Content-Type: application/json' \
  -d '{"is_private": true}'
```

Then repeat 9b — the documents in `$FOLDER_ID` (and any descendant folder) MUST no longer appear in the employee's list.

Direct fetch/download also 404s:

```bash
curl -b employee_cookies.txt -o /dev/null -w "%{http_code}\n" \
  "http://localhost:3001/api/v1/employee/documents/$DOC_ID"
# → 404

curl -b employee_cookies.txt -o /dev/null -w "%{http_code}\n" \
  "http://localhost:3001/api/v1/employee/documents/$DOC_ID/download"
# → 404
```

### 9d. Un-mark private and re-verify visibility returns

```bash
curl -b cookies.txt -X PATCH http://localhost:3001/api/v1/admin/folders/$FOLDER_ID \
  -H 'Content-Type: application/json' \
  -d '{"is_private": false}'

curl -b employee_cookies.txt "http://localhost:3001/api/v1/employee/documents"
# → document reappears
```

---

## 10. Download and `last_accessed_at` update

```bash
# Capture the value before
BEFORE=$(curl -b cookies.txt -s "http://localhost:3001/api/v1/admin/documents/$DOC_ID" | jq -r '.data.last_accessed_at')

# Download
curl -b cookies.txt -D - -o /tmp/downloaded.pdf \
  "http://localhost:3001/api/v1/admin/documents/$DOC_ID/download"

# Capture the value after
AFTER=$(curl -b cookies.txt -s "http://localhost:3001/api/v1/admin/documents/$DOC_ID" | jq -r '.data.last_accessed_at')

echo "before=$BEFORE  after=$AFTER"
```

Expected:
- HTTP 200 with `Content-Disposition: attachment; filename*=UTF-8''handbook.pdf`.
- `$BEFORE` is `null` (first-ever access) or an earlier timestamp; `$AFTER` is a later timestamp.
- A pure-metadata `GET` (step 9b equivalent for admin) does NOT update `last_accessed_at`.

---

## 11. Run the test suite

```bash
pnpm --filter api test -- --testPathPattern="document"
```

Expected: all `folder.service.spec.ts` and `document.service.spec.ts` tests pass. See `plan.md` §Task-Ready Test Coverage for the matrix.

---

## 12. Cleanup (optional)

Roll back the migration for a clean re-run:

```bash
pnpm --filter api prisma migrate resolve --rolled-back <migration-name>
# or, simpler in dev:
pnpm --filter api prisma migrate reset
```

Note: `migrate reset` wipes the dev DB. Only run locally.

---

## Troubleshooting

- **`P2002` on folder create** — unique-index collision; check case-insensitive name at the target parent.
- **`P2003` on document create** — FK violation; verify `folder_id` / `assigned_to` reference existing non-soft-deleted rows.
- **413 Payload Too Large from the edge** — upload size ceiling. The API itself returns 422 via multer/service validation; a 413 from the proxy means the gateway (e.g., nginx) has a stricter body limit than 20 MB. Adjust the gateway first.
- **Employee 404 when they expect to see a shared doc** — check for a private ancestor folder (9c). Admin can toggle `is_private` to inspect.
- **Download works but `last_accessed_at` doesn't update** — check API logs; per spec the update is best-effort and logs on failure. Verify the DB permission on `UPDATE documents`.
