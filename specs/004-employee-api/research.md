# Research: M04 — Employee API

All unknowns resolved below. No open `NEEDS CLARIFICATION` items remain. Decisions follow the project conventions in `CLAUDE.md` and patterns established by M02/M03.

---

## Decision Log

### 1. Ownership of `departments` and `positions` tables

**Decision**: M04 creates **minimal stub models** for `Department` and `Position` (id, name, is_active, timestamps, back-relations to Employee). M05 extends both tables with `description`, `parent_id`, `is_active` (already present), and hierarchy queries.

**Rationale**: `Employee.department_id` and `Employee.position_id` are `NOT NULL` FKs — the target tables must exist before `employees` can be inserted. `STATUS.md` puts M04 and M05 on parallel engineering tracks, both unblocked after M03, so M04 cannot wait. The pattern mirrors M02, which created stub `Admin` / `Employee` models later extended by M03 (RBAC back-relations) and M04 (all 29 profile columns).

**Stub columns** (M04-owned):
| Table | Columns |
|-------|---------|
| `departments` | `id`, `name` (unique), `is_active` (bool, default true), `created_at`, `updated_at` + back-relation `employees: Employee[]` + `positions: Position[]` |
| `positions` | `id`, `name`, `department_id` (FK), `is_active` (bool, default true), `created_at`, `updated_at` + back-relation `employees: Employee[]`; composite unique on `(name, department_id)` |

**M05 extensions** (additive, non-breaking):
- `departments.description TEXT NULL`, `departments.parent_id UUID NULL` + self-relation + `children` back-relation
- `positions.description TEXT NULL`

**Alternatives considered**:
- Hard-block M04 behind M05: rejected — contradicts the explicit parallel-track plan in `STATUS.md`.
- Drop FKs, use plain `UUID` columns with no Prisma relation: rejected — loses referential integrity, blocks eager-loaded queries, and forces manual JOIN plumbing in serializers.
- Introduce a separate "M03.5 org structure stubs" module: rejected — creates spec drift; the spec numbering is fixed.

---

### 2. Ownership of the `files` table and storage abstraction

**Decision**: M04 owns the `files` table **and** the `StorageModule` / `FilesService` / driver layer. Future modules (M10 Assets, M11 Documents, M14 Settings, M07 Leave attachments, M09 Recruitment resumes) consume it by injecting `FilesService` / `StorageService` from the `@Global()` `StorageModule`.

**Rationale**: M04 is the earliest module requiring file uploads (employee avatars) and the earliest that the storage abstraction would be introduced organically. Six downstream specs reference the storage abstraction verbatim; leaving it unowned creates a cross-module dependency vacuum. Building it here — once — prevents divergence.

**Driver model**:
```ts
interface StorageDriver {
  put(buf: Buffer, opts: { mime: string; collection: Collection; originalName: string }):
    Promise<{ disk: string; path: string }>;
  remove(disk: string, path: string): Promise<void>;
  url(disk: string, path: string): string; // presigned for S3, direct URL for local
}
```

Two drivers at initial rollout:
- `LocalStorageDriver` — writes under `{STORAGE_LOCAL_ROOT}/{collection}/{uuid}.{ext}`; `disk='local'`; URL built from `APP_URL + '/uploads/' + collection + '/' + basename`
- `S3StorageDriver` — uses `@aws-sdk/client-s3` `PutObjectCommand` / `DeleteObjectCommand`; `disk` = bucket; URL via `getSignedUrl` (default 3600s) or `S3_PUBLIC_URL_BASE + '/' + key` when configured

Active driver chosen at module init from `STORAGE_DRIVER` env (`local` | `s3`).

**Alternatives considered**:
- Inline avatar storage in `ProfileService` (no abstraction): rejected — guarantees divergence when M10/M11/M14 each reinvent their own file handling.
- Defer abstraction to M11 (Documents): rejected — M04's avatar feature would then block on M11, reversing the published dependency graph.
- Use `@nestjs/serve-static` only and skip DB rows: rejected — spec shape for every consumer needs `id`, `mime_type`, `size`, `original_name` for audit/cleanup; a DB record is required.

---

### 3. Employee ID generation under concurrency

**Decision**: Fixed-prefix IDs (`EMP-NNNN`, e.g., `EMP-0001`, `EMP-0002`) generated inside a Postgres **advisory lock**. The lock is released at transaction end (`pg_advisory_xact_lock`). A single global sequence — no per-department prefix.

**Algorithm**:
```
1. Compute lockKey = hashtext('empid:EMP')  -- stable int4, single global key
2. BEGIN transaction
3.   SELECT pg_advisory_xact_lock(lockKey)
4.   SELECT employee_id FROM employees
     ORDER BY employee_id DESC LIMIT 1
5.   nextNum = parseInt(last.substring(4)) + 1  (or 1 if none; "EMP-" is 4 chars)
6.   newId = 'EMP-' + zeroPad(nextNum, 4)
7.   INSERT employee with newId
8. COMMIT -- lock releases automatically
```

**Rationale**:
- Advisory locks are acquired transactionally (`_xact_lock` variant) — no manual release code path on failure
- Single global lock — simple, no prefix-resolution logic needed
- Works correctly under prepared-statement concurrency and serializable isolation
- Fixed prefix avoids edge cases with department name changes, short names, or employee transfers

**Alternatives considered**:
- Department-prefixed IDs (`ENG0001`, `MKT0002`): rejected — creates issues when employees transfer departments (ID would become misleading), edge cases with short department names, and added complexity for per-prefix locking.
- Single Postgres `SEQUENCE`: viable but harder to produce the `EMP-NNNN` format directly; advisory lock + MAX query is more explicit and equally safe.
- Application-level mutex (e.g., Redis `SETNX`): rejected — adds infra dependency; already have Postgres.
- Optimistic retry on unique-constraint violation: rejected — acceptable for occasional collisions but wastes work under sustained concurrent inserts (e.g., bulk import of 500 employees).

**Implementation note**: Prisma exposes `$executeRawUnsafe` and `$queryRawUnsafe`; `employee-id.service.ts` wraps the advisory-lock + SELECT in a single raw query, then returns the new id to the caller inside the same `$transaction` scope so the lock persists across the INSERT.

---

### 4. Bulk import: file parsing and transaction strategy

**Decision**:
- **Parser selection by content type**: `.xlsx` → `exceljs`; `.csv` → `papaparse` with `header: true`, `dynamicTyping: false` (preserve leading zeros on national IDs).
- **Parse-then-validate-then-insert** in three phases; per-row errors are collected and returned alongside successful imports (partial success is fine per spec § Business Rule 6).
- **Transaction**: one `prisma.$transaction` wrapping all successful-row INSERTs. If the batch is too large (> 500 rows), split into chunks of 500 per transaction so a single chunk failure does not lose the full batch.

**Smart parsing rules** (per spec Business Rule 6):
- Dates — accept `YYYY-MM-DD`, `DD/MM/YYYY`, `MM/DD/YYYY`, and Excel serials (`exceljs` returns `Date` for cells formatted as dates; for raw numbers < 60000 assume Excel serial); also parse month names (`January 15 1990`).
- National IDs — Excel may coerce to scientific notation (e.g., `2.5E+13`); always read as `cell.text` (not `cell.value`) to preserve the raw string. For CSV, `dynamicTyping: false` keeps strings intact.
- Passwords — generated per row with `crypto.randomBytes(9).toString('base64url')` + 1 uppercase + 1 symbol to satisfy future password rules, then hashed via `bcrypt` with cost 12 before insert.
- Welcome email — after each successful insert, `MailService.sendWelcomeEmail(email, tempPassword)` logs the payload to console (stub — real email transport deferred to a future module).

**Rationale**:
- `exceljs` handles Excel formatting quirks better than `xlsx` (node-xlsx); actively maintained
- `papaparse` is the most battle-tested csv parser for JS and correctly handles quoted commas
- Partial-success mirrors user expectations for bulk imports and avoids punishing admins for a single bad row

**Alternatives considered**:
- All-or-nothing transaction: rejected — spec explicitly allows partial success ("import valid rows and report failures").
- Stream-based insert (row-by-row): rejected — defeats batch-optimized `prisma.createMany`.
- `SheetJS/xlsx`: rejected — licensed under a custom non-open-source license for recent versions.

---

### 5. Avatar upload handling: file size, types, storage

**Decision**:
- Enforce `Content-Type` at the Multer layer via `fileFilter`; only `image/jpeg`, `image/png`, `image/webp` pass.
- Enforce size at the Multer layer via `limits: { fileSize: 2 * 1024 * 1024 }` (2 MB). Multer rejection → NestJS `PayloadTooLargeException` → 413 (mapped to 422 by the exception filter per the error table).
- **No thumbnail generation** — store original only. Frontend handles display sizing via CSS/`<img>` attributes. One `files` row per avatar; employee references it via `avatar_id`.
- `FileResource` returned to clients includes `id`, `url`, `original_name`, `mime_type`, `size` — no `thumbnail_url`.

**Rationale**:
- Avatars are small (≤ 2 MB); frontend can resize trivially. Skipping thumbnails avoids adding `sharp` as a dependency for a single use case and keeps the upload path simple.
- If thumbnails are needed later, they can be added as a background job without changing the API contract (add an optional `thumbnail_url` field).

**Alternatives considered**:
- Generate 256×256 thumbnail via `sharp` synchronously: rejected per clarification — adds unnecessary dependency and complexity for profile photos.
- Background job (BullMQ / Redis queue): rejected — overkill; not justified without thumbnail requirement.
- Client-side thumbnailing: rejected — inconsistent quality across browsers.

---

### 6. Concurrency and soft-delete semantics on email/employee_id

**Decision**:
- `email` and `employee_id` carry **unique indexes that include soft-deleted rows** (standard Postgres UNIQUE). Reassignment after soft delete is blocked by design.
- Create and update: `deleted_at IS NOT NULL` rows are treated as "reserved" — a client attempting to reuse an email from a soft-deleted employee gets `409 Conflict`.
- List/query default: `WHERE deleted_at IS NULL`. Admins have no "include deleted" query param in M04 (future feature).

**Rationale**: Consistent with legacy behavior in `old-code/` and with the spec text: *"The `employee_id` and email remain reserved (cannot be reused)."*

**Alternatives considered**: Partial-unique index `WHERE deleted_at IS NULL`: rejected per spec.

---

### 7. `reporting_to` cycle prevention

**Decision**: On `POST` and `PUT` of `reporting_to`, the service walks the chain upward via recursive CTE (Postgres `WITH RECURSIVE`) starting at the target manager and rejects if the current employee appears among the ancestors. Depth is capped at 50 to bound unbounded loops on data corruption.

**Rationale**:
- Single query (`$queryRaw`) — no N+1
- Catches self-assignment, direct cycles, and multi-hop cycles
- Cap protects against a pathological existing chain

**Implementation sketch**:
```sql
WITH RECURSIVE ancestors AS (
  SELECT id, reporting_to, 1 AS depth
  FROM employees WHERE id = $target_manager_id
  UNION ALL
  SELECT e.id, e.reporting_to, a.depth + 1
  FROM employees e
  JOIN ancestors a ON e.id = a.reporting_to
  WHERE a.depth < 50
)
SELECT 1 FROM ancestors WHERE id = $current_employee_id LIMIT 1
```
If the query returns a row, the service throws `BadRequestException('Reporting chain cycle detected')`.

**Alternatives considered**:
- Iterative JS loop: rejected — requires N queries for depth N.
- `LTREE` materialized path: rejected — over-engineered for a feature that mutates infrequently.

---

### 8. Employee self-service update: whitelisting strategy

**Decision**: `UpdateProfileSchema` in `packages/dto/src/employee/update-profile.schema.ts` explicitly lists the 5 allowed fields (`personal_email`, `phone`, `address`, `emergency_contact_name`, `emergency_contact_phone`). Zod's `.strict()` is **not** used at the validation layer — instead the pipe allows unknown fields to pass, and `ProfileService.updateMe()` builds the Prisma update payload from the **validated** object only. Restricted fields in the original body are silently ignored (per spec Business Rule 5).

**Rationale**: Zod's `.strict()` would throw on unknown fields, but the spec requires *silent* ignore — "Any other fields in the request body are silently ignored." Filtering post-validation is the safest interpretation.

**Alternatives considered**:
- `.passthrough()` + manual `pick()`: functionally equivalent to the chosen approach; chosen version is more explicit.
- `.strict()` + return error: rejected — contradicts spec.

---

### 9. Endpoint for `/employees/:id/attendance` and `/employees/:id/requests` in M04 scope

**Decision**: Implement both endpoints in M04 as **stub passthroughs** that return `{ data: [], meta: { page: 1, limit: 15, total: 0, totalPages: 0 } }` until the owning module (M06 Attendance, M07 Leave) is complete.

**Rationale**: The spec lists these under "Admin Endpoints" and marks them as part of M04's acceptance criteria. Stubbing satisfies the contract and unblocks M20 (Employee Pages) from making spurious "future" calls. Implementation teams for M06/M07 will fill them in when they build those modules.

**Alternatives considered**:
- Defer endpoints to M06/M07: rejected — the spec explicitly lists them as M04 acceptance criteria.
- Return 501 Not Implemented: rejected — frontends would need special handling; an empty paginated list is a valid, monotonic shape.

---

### 10. RBAC permission keys for admin endpoints

**Decision**: Use the already-defined `PERMISSIONS` constants from `apps/api/src/rbac/constants/permissions.ts`:

| Endpoint | Permission key |
|----------|---------------|
| `GET /admin/employees` | `employees.view` |
| `POST /admin/employees` | `employees.create` |
| `GET /admin/employees/:id` | `employees.view` |
| `PUT /admin/employees/:id` | `employees.update` |
| `DELETE /admin/employees/:id` | `employees.delete` |
| `POST /admin/employees/import` | `employees.import` |
| `GET /admin/employees/:id/attendance` | `attendance.view` |
| `GET /admin/employees/:id/requests` | `leave.view` |

**Rationale**: All 8 keys are pre-seeded in M03 (`DEFAULT_PERMISSIONS` includes all five `employees.*` + `attendance.view` + `leave.view`). `PermissionsGuard` handles auth enforcement.

**No changes** to `permissions.ts` constants are required for M04.

---

### 11. Response envelope interaction with `ResponseInterceptor`

**Decision**: Controllers return either:
- A plain object like `{ message: 'Employee created', data: <serialized> }` — the interceptor unwraps `data` and preserves `message`
- A paginated object like `{ message: 'Employees retrieved', data: [...], meta: {...} }` — interceptor preserves `meta` and `data`

The interceptor (`apps/api/src/common/interceptors/response.interceptor.ts` line 22–39) already handles both cases; controllers do not need to construct the envelope manually.

**Rationale**: Mirrors the pattern used in `AdminAuthController` / `EmployeeAuthController` from M02.

---

### 12. Testing strategy

**Decision**:
- **Unit tests (Jest)** for `EmployeeService`, `EmployeeIdService`, `EmployeeImportService`, `ProfileService`, `FilesService`, `LocalStorageDriver` with `PrismaService` and driver interface **mocked** — per NestJS testing idioms (`Test.createTestingModule(...).overrideProvider(...).useValue(...)`)
- **E2E tests (Jest + Supertest)** for the controllers hitting a real Postgres (Docker `postgres:16`) via `DATABASE_URL=postgresql://test:test@localhost:5433/hrm_test`; per-test DB reset via `prisma migrate reset --force --skip-seed` in the suite's `beforeAll`.
- The integration tests **do not mock Prisma** — consistent with the team's principle "integration tests must hit a real database" (from `.claude/memory/feedback_testing.md` if present; aligns with the CLAUDE.md spirit of trusting framework guarantees).

**Rationale**: Matches the M03 pattern (`apps/api/src/rbac/rbac.spec.ts` is purely unit; future integration suite covers the wire layer). Running e2e against a real DB catches Prisma query shape mismatches and advisory-lock behavior that mocks cannot.

**Alternatives considered**:
- Mock Prisma in e2e: rejected — would miss the advisory-lock behavior entirely.
- Testcontainers: viable but overkill for local dev; a dedicated docker-compose test DB is simpler.

---

### 13. `updated_at` on the `files` table

**Decision**: `files` carries `updatedAt` per the standard convention. In practice rows are never updated (files are immutable — replace-then-delete-old on avatar change), but the column is cheap and consistent.

**Rationale**: Deviating from convention for a micro-optimization creates inconsistency across the schema. Consistency wins.

---

## Open questions considered and resolved

| Question | Resolution |
|----------|-----------|
| Should the import endpoint support resuming on partial failure? | No — partial success is already built-in; resume is an ops concern, not product scope. Future feature. |
| Should we version the response envelope (`v1` field)? | No — `/api/v1/` path prefix is the only versioning dimension per `CLAUDE.md`. |
| Should password reset use the M02 flow? | Yes — M02 already exposes `POST /api/v1/auth/employee/forgot-password` and `POST /api/v1/auth/employee/reset-password`; welcome emails link to the latter. |
| Should we track `password_set_at` in M04? | Yes — spec § Business Rule 9 requires it. Initially `NULL` after import/create; set to `NOW()` once the employee completes password reset via M02's flow. An out-of-scope M02 enhancement will write this; for M04 we include the column and default it to `NULL`. |
| Should `avatar_id` cascade-delete to employees? | No — `ON DELETE SET NULL`. Deleting a file should not affect the employee row; callers cascade manually via `FilesService.delete()` driven by the employee flow. |

---

## References

- Spec: `specs/004-employee-api/spec.md`
- CLAUDE.md (repo root)
- Old Filament implementation: `old-code/filament-hrm/app/Http/Controllers/V2/Admin/EmployeeController.php` (reference only — do not modify)
- M02 patterns: `apps/api/src/auth/`
- M03 patterns: `apps/api/src/rbac/`, `apps/api/prisma/seed.ts`
