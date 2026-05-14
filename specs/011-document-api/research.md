# Phase 0 Research — M11 Document API

**Feature:** 011 — Document API
**Date:** 2026-04-23
**Sources:** `spec.md` (post-`/speckit-clarify`), `CLAUDE.md`, `.specify/memory/constitution.md`, existing `apps/api/src/` modules, `apps/api/prisma/schema.prisma`, `packages/dto/`, `packages/types/`

---

## R1 — Unknowns Extracted from Technical Context

All NEEDS CLARIFICATION items in the plan template have been resolved. No unresolved unknowns remain.

Items that were **candidate unknowns** during drafting and are now **decided**:

- Controller/DTO/Service/Prisma layering → decided (Principle IV; existing convention).
- Auth model for admin vs employee → decided (`@CurrentUser() user: { id, type }`; separate guards).
- Pagination parameter naming (`limit` vs `per_page`) → decided (`per_page`, recorded as follow-up clarification).
- File-streaming mechanism for downloads → decided (see R3 below).
- Case-insensitive folder-name uniqueness → decided via clarification; enforcement mechanism → see R4.
- Private-folder ancestry check for employee visibility → decided via clarification; query mechanism → see R5.

---

## R2 — Prisma Transaction Strategy for Document Upload

**Decision:** Two-step with explicit compensation. Call `storageService.upload(...)` first to produce a `File` row; then `prisma.document.create({ data: { ..., file_id: file.id } })`. If the `document.create` throws, compensate by calling `storageService.delete(file.id)` inside a `try/finally` (best-effort).

**Rationale:**
- Prisma transactions (`$transaction`) cannot encapsulate side-effectful filesystem/S3 writes. The storage write happens outside the DB.
- Failure modes:
  1. Storage write fails → no DB row created → no orphan. Clean.
  2. Storage write succeeds, DB insert fails → orphan file. Compensation (`storageService.delete`) cleans it up.
  3. Compensation itself fails → orphan file remains. Acceptable: spec §Out of scope includes "Orphan/purge cleanup of files in storage for soft-deleted documents" and by extension storage-level orphans from failed creates. Log and move on.
- Spec §Business Rule 5: "The storage service handles disk placement." — aligns with this approach.

**Alternatives considered:**
- **All-or-nothing inside `$transaction`**: rejected — storage writes are not Prisma-aware.
- **Upload last, after DB commit**: rejected — would require creating a `Document` with a placeholder `file_id`, violating the `NOT NULL` constraint on `Document.file_id` (spec schema).
- **Two-phase commit with a temp files table**: rejected — out-of-scope complexity for the current release.

---

## R3 — Download Streaming Mechanism

**Decision:** Add `get(disk: string, path: string): Promise<Buffer>` to the `StorageDriver` interface and implement in both `LocalStorageDriver` and `S3StorageDriver`. Add `StorageService.get(fileId)` that returns `{ file: File; buffer: Buffer }`. In the download controller method, use `@Res({ passthrough: false }) res: Response` to set headers (`Content-Type`, `Content-Disposition: attachment; filename*=UTF-8''<rfc5987-encoded>`) and `res.send(buffer)` or `res.end(buffer)`.

**Rationale:**
- Direct static-file serving via `StorageDriver.url()` would bypass authentication and the employee-visibility rules (spec §Business Rule 4 + Clarification on private folders).
- Buffer-based reads are acceptable because:
  - Spec caps file size at 20 MB. A 20 MB Node Buffer is well within memory budget for a typical Nest container.
  - Node `ReadableStream` pipe-through would require more infrastructure (chunked headers, error handling) with no measurable benefit at this size.
- The `get()` interface method is a strictly additive change to the storage abstraction and is a direct consequence of M11's download contract (Principle III carve-out).
- RFC 5987 encoding is mandatory because Arabic filenames appear in this RTL-supported platform; raw ASCII `filename="..."` will mangle non-ASCII characters.

**Alternatives considered:**
- **Stream-based `get()`** (`Promise<Readable>`): rejected for this release — more moving parts, harder to test, and the buffer approach meets the 20 MB SLA. Can be upgraded later without breaking the interface (add a sibling `getStream()` method then).
- **Presigned S3 URLs** for `s3` driver + local stream for `local`: rejected — diverges behavior between drivers (inconsistent access-control timing windows; spec wants uniform behavior) and leaks the storage backend into the controller.
- **Redirect to a separate internal download route**: rejected — doubles the auth round-trip for no benefit.

**Follow-up note for future modules:** If M-something needs to stream very large files (e.g., video), introduce `StorageDriver.getStream()` and deprecate buffer-only `get()` for that use case.

---

## R4 — Case-Insensitive Folder Name Uniqueness

**Decision:** Use a PostgreSQL partial unique index with a `COALESCE` sentinel for the nullable `parent_id`: `CREATE UNIQUE INDEX folders_parent_name_unique ON folders (COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name)) WHERE deleted_at IS NULL;`. This index is added manually to the migration file after `prisma migrate dev --create-only`, because Prisma's `@@unique([...])` directive cannot express functional components (`lower()`, `COALESCE`) or partial predicates (`WHERE`).

**Rationale:**
- Enforcing at the database level prevents race conditions: two concurrent `POST /folders` with the same name under the same parent cannot both succeed.
- `lower(name)` gives case-insensitive equivalence without maintaining a separate `name_lowered` column.
- `WHERE deleted_at IS NULL` matches the clarified rule: soft-deleted folders are excluded from the uniqueness check.
- `COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)` collapses NULL parent_id (root-level folders) onto a single sentinel UUID so root-level folders with the same case-folded name DO collide — without depending on PostgreSQL 15's `NULLS NOT DISTINCT`. The original plan used `NULLS NOT DISTINCT`, which was rejected during `/speckit-implement` migration apply (2026-04-26): the dev environment had PG <15, and the more portable COALESCE approach works on PG >= 12.
- On unique-index violation, Prisma raises a `P2002` error, which the service layer catches and translates to a `ConflictException` (→ 409). The service **also** performs a pre-insert pretty check (same query) to produce a clean 409 without relying on an exception round-trip for the common case — but the DB constraint is the authoritative backstop.

**Alternatives considered:**
- **`CITEXT` column**: rejected — adds an extension dependency and changes schema semantics beyond what's needed.
- **Application-only check** (no DB index): rejected — race-unsafe under concurrent requests.
- **Separate `name_normalized` column with `@@unique`**: rejected — double-storage of name for no additional benefit over a functional index.

---

## R5 — Employee Visibility Query (Private-Folder Ancestry)

**Decision:** Implement the ancestry check as a **recursive Common Table Expression (CTE)** in a single raw Prisma query. Given a user id, the query computes all `document_id`s that are visible, then pages over that result set:

```sql
WITH RECURSIVE folder_tree AS (
  -- Base case: every folder + its own is_private flag
  SELECT id, parent_id, is_private FROM folders WHERE deleted_at IS NULL
),
private_folders AS (
  -- Traverse upward: a folder is "blocked" if any ancestor has is_private = true
  SELECT f.id
  FROM folder_tree f
  WHERE EXISTS (
    WITH RECURSIVE up AS (
      SELECT id, parent_id, is_private FROM folder_tree WHERE id = f.id
      UNION ALL
      SELECT ft.id, ft.parent_id, ft.is_private FROM folder_tree ft JOIN up ON ft.id = up.parent_id
    )
    SELECT 1 FROM up WHERE is_private = true
  )
)
SELECT d.* FROM documents d
WHERE d.deleted_at IS NULL
  AND (d.assigned_to = $1 OR (d.assigned_to IS NULL AND d.is_private = false))
  AND (d.folder_id IS NULL OR d.folder_id NOT IN (SELECT id FROM private_folders));
```

**Rationale:**
- Recursive CTEs are native to PostgreSQL 15 (pinned).
- A single query avoids N+1 upward walks in application code.
- The `folder_tree` CTE is computed once per query and benefits from the existing `folders_parent_id` index.
- In practice the `private_folders` set is tiny (HR admins set only a handful of folders private), so the IN-clause remains cheap.

**Alternatives considered:**
- **Iterative parent walk in application code**: rejected for list queries (O(docs × depth) DB round-trips). Acceptable for single-document fetch only; we'll use this for `findById({ scope: 'employee' })` where it's cheap.
- **Materialized path** (`folders.path = '/uuid1/uuid2/.../uuidN'`): rejected — requires maintaining the path on every move/rename, out of scope for this release. Can be introduced later if list query hot paths warrant it.
- **Closure table** (`folder_ancestors`): rejected — same rationale.

**Query-performance expectation:** ≤ 50 ms at p95 for the 10k-document / 2k-folder scale in the plan's Scale/Scope. If benchmarks in `quickstart.md` disprove this, we fall back to materialized paths in a follow-up migration.

**For single-document employee fetch (`GET /employee/documents/:id`):** iterative parent walk is fine (one query per ancestor up to root, usually < 5 hops). Keep it simple here.

---

## R6 — `last_accessed_at` Best-Effort Update

**Decision:** On successful download, issue `prisma.document.update({ where: { id }, data: { last_accessed_at: new Date() } })` **after** the buffer is written to the response, wrapped in `try/catch` that logs but does not throw. The response is already sent; a failed update must not attempt to roll back the download.

**Rationale:** Spec §Business Rule 9 ("best-effort audit signal, not a transactional invariant"). Writing before `res.end` would force the client to wait on a DB write it doesn't care about.

**Alternatives considered:**
- **Fire-and-forget update before send**: rejected — if the update fails, Nest logs it as an unhandled promise rejection without a meaningful trace, polluting the logs.
- **Audit log table instead of column**: rejected — out of scope for this module; `last_accessed_at` is specified as a column on `documents`.

---

## R7 — Multer Memory vs Disk Storage

**Decision:** `MulterModule.register({ storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } })`. Files are held in memory as `Buffer` during the request, handed to `StorageService.upload()`, then discarded when the response ends.

**Rationale:**
- 20 MB max × expected concurrency (≤ a few simultaneous uploads per small HR team) is well within container memory.
- Avoids the temp-file cleanup problem of disk storage.
- Storage drivers already accept `Buffer` (see `StorageDriver.put(buffer, opts)`).

**Alternatives considered:**
- **Disk storage with temp dir**: rejected — adds cleanup complexity and provides no throughput benefit at this scale.

---

## R8 — MIME & Extension Validation (Two Layers)

**Decision:** Validate in two layers to defend against malformed clients:
1. **Multer `fileFilter`** rejects early based on `file.mimetype` against the 10-entry whitelist from spec §Validation Rules (422-equivalent path but translated to a `BadRequestException` → 422).
2. **Service-level re-check** inside `DocumentService.create()` compares both `file.mimetype` AND the extracted extension from `file.originalname`. If either fails, throw `UnprocessableEntityException` (422).

**Rationale:**
- `fileFilter` runs on every request and is cheap; it's the fast path.
- Service-level re-check catches cases where a client spoofs `Content-Type` to a whitelisted MIME but uses a disallowed extension, or vice versa.
- Allowed extensions (from spec): `pdf doc docx xls xlsx ppt pptx jpg jpeg png zip`.
- MIME whitelist (from spec): `application/pdf, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document, application/vnd.ms-excel, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-powerpoint, application/vnd.openxmlformats-officedocument.presentationml.presentation, image/jpeg, image/png, application/zip`.

**Alternatives considered:**
- **Magic-byte sniffing** (e.g., `file-type` package): rejected — adds a dep; out of scope for this release. Can be layered on later without re-designing.

---

## R9 — Error-to-Status Mapping Summary

Derived from CLAUDE.md §Error Mapping and spec §Acceptance Criteria. Documented here so `/speckit-tasks` can author consistent 4xx assertions.

| Condition | Exception | HTTP |
|-----------|-----------|------|
| Unauthenticated request | `UnauthorizedException` | 401 |
| Admin endpoint accessed by employee (or vice versa) | `ForbiddenException` | 403 |
| Folder/document not found OR employee cannot see it | `NotFoundException` | 404 |
| Folder not empty on delete | `ConflictException` | 409 |
| Folder name collision (same parent, case-insensitive, non-soft-deleted) | `ConflictException` | 409 |
| Invalid DTO field (type, length, format) | Zod `ZodError` via `ZodValidationPipe` → mapped to `BadRequestException` (400) or `UnprocessableEntityException` (422) per existing pipe | 422 |
| File too large or wrong MIME | `BadRequestException` (multer limit) or `UnprocessableEntityException` (service re-check) | 422 |
| Circular reference on folder move | `UnprocessableEntityException` | 422 |
| Self-reference on folder move | `UnprocessableEntityException` | 422 |

**Note (R9.1, verified 2026-04-23 during `/speckit-analyze`):** The existing `ZodValidationPipe` at `apps/api/src/common/pipes/zod-validation.pipe.ts` throws `UnprocessableEntityException` (HTTP 422), not `BadRequestException` (400). Spec AC34 ("Validation errors return 422 with field-level messages") is therefore satisfied by the reused pipe with no further action needed. The pipe's thrown payload is `{ message: 'Validation failed', errors: { <field>: [<messages>] } }` which the global `HttpExceptionFilter` wraps as `{ status: false, message, errors }` — exactly matching the spec's envelope.

---

## R10 — Serializer Pattern

**Decision:** Mirror existing `apps/api/src/department/serializers/` pattern. Each serializer exports a pure function `serializeX(entity: PrismaEntity, options?: ...): XResource`. Admin and employee document serializers are **separate files** (not a branching single function) because the output shapes differ materially — the employee serializer hides `assigned_to`, `is_private`, `deleted_at`, `created_by`, and `last_accessed_at`.

**Rationale:** Matches convention and makes employee-scope test assertions cleaner ("serializer output has no `assigned_to` key" instead of "serializer output has `assigned_to: undefined`").

---

## Summary

All design unknowns are resolved. The plan can proceed to Phase 1 artifacts (`data-model.md`, `contracts/`, `quickstart.md`). No blocking dependencies on unspecified platform infra. One scoped cross-module edit (storage `get()`) is justified under Principle III and documented in `plan.md` §Complexity Tracking.
