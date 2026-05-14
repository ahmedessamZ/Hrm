# M11 — Document API

**Status:** `not-started`
**Layer:** backend
**Depends on:** M04
**Required by:** M24, M31
**Plan gate:** all

---

## Spec

Document management API with hierarchical folder structure and file upload support via storage abstraction. HR admins manage folders and documents, assign documents to specific employees or share with all. Employees view and download documents assigned to them or shared globally. Files are stored through the storage abstraction layer (files table). Soft delete is supported for documents. This is a PaaS module — no multi-tenancy, no feature flags.

---

## Clarifications

### Session 2026-04-23

- Q: What does `Folder.is_private = true` mean for employee visibility? → A: Documents inside a private folder are hidden from ALL employees, regardless of the document's `assigned_to` or `is_private` value (folder-level override).
- Q: When is `Document.last_accessed_at` updated? → A: Updated only on download (`GET :id/download`) by any user (admin or employee). Metadata views do not update it.
- Q: What happens to the underlying file in storage when a document is soft-deleted? → A: File stays in storage on soft-delete (so restore can reuse it). No hard-delete endpoint exists in this module; orphan cleanup is out-of-scope.
- Q: What `Content-Disposition` should document downloads use? → A: Always `attachment; filename="<original_name>"` — force download for every MIME type. No inline rendering (consistent with "Document preview/rendering in browser" being out-of-scope).
- Q: Should folder names be unique within the same parent? → A: Yes — case-insensitive uniqueness of `name` within the same `parent_id` (excluding soft-deleted folders). Collisions return 409 Conflict. Folders with different parents may share a name.
- Q: Should this module use `limit` or `per_page` for pagination page-size, given every other API module uses `per_page`? → A: Use `per_page` for codebase consistency (Principle IV — Architectural Conventions Are Normative). The "API Endpoints" tables above that show `limit` are superseded; final query param is `per_page` (default 15, max 100). Recorded during `/speckit-plan` on 2026-04-23.
- Q: What should `POST /admin/documents/:id/restore` return when the target document is NOT currently soft-deleted (`deleted_at IS NULL`)? → A: 404 Not Found. Rationale: the endpoint's purpose is to undo a prior soft-delete; calling it on an active document is not a valid state transition. Returning 404 matches the generic "this document is not in a restorable state" semantics without leaking existence. Recorded during `/speckit-analyze` on 2026-04-23.
- Q: How are the 401 (unauthenticated) and 403 (wrong user type) acceptance criteria tested at the M11 scope? → A: Transitively via the reused guards (`JwtAuthGuard`, `AdminGuard`, `EmployeeGuard`). These guards own their unit tests in the modules that define them; M11 does not re-assert them. Permitted by Constitution Principle V (service-layer coverage is the mandatory test budget; reused middleware is out-of-scope per feature). Recorded during `/speckit-analyze` on 2026-04-23.
- Q: AC35 says "all endpoints have unit AND e2e tests" — but Constitution Principle V defers e2e tests to M32. How is this reconciled? → A: E2E tests are explicitly deferred to M32 (testing-infrastructure module). M11 ships with service-layer unit tests (mocked `PrismaService`) covering every branching path per Principle V. When M32 lands, M11's e2e coverage is added there — not retroactively here. Recorded during `/speckit-analyze` on 2026-04-23.

---

## Scope

### In scope
- Admin: folder CRUD with hierarchical nesting (parent_id self-reference)
- Admin: document CRUD with file upload via storage abstraction (files table)
- Admin: assign document to specific employee or leave unassigned (shared with all)
- Admin: soft-delete and restore documents
- Admin: list documents with filters (folder, employee, file type)
- Admin: move document between folders
- Employee: list documents assigned to them or shared (assigned_to is null)
- Employee: view document detail
- Employee: download document file
- Folder deletion protection: non-empty folders cannot be deleted
- File size limit: 20MB
- Allowed file types: pdf, doc, docx, xls, xlsx, ppt, pptx, jpg, jpeg, png, zip

### Out of scope
- Document versioning (future)
- Document approval workflow (future)
- Full-text search within document content (future)
- Bulk upload (future)
- Folder sharing permissions (all folders are admin-managed)
- Document expiry dates
- Document preview/rendering in browser
- Hard delete of documents (only soft-delete + restore are supported)
- Orphan/purge cleanup of files in storage for soft-deleted documents
- Virus/malware scanning of uploaded files (validation is limited to MIME whitelist + file-size ceiling; deferred to a future security-hardening module)

---

## Database Tables

> **Canonical schema: see [data-model.md](./data-model.md) §"Prisma Schema Fragment (drop-in)".** The fragment below uses logical column names in snake_case for readability. The actual `schema.prisma` uses camelCase TypeScript field names mapped to snake_case database columns via `@map` (existing codebase convention — see `apps/api/prisma/schema.prisma`).

**Field notes:**
- `Folder.deleted_at` — reserved for future folder soft-delete; no soft-delete endpoint exists for folders in this release. The column is present so that the case-insensitive name-uniqueness partial unique index (`WHERE deleted_at IS NULL`) can scope correctly from day one.
- `Document.metadata` (JsonB) — forward-compatible extension field. No MVP endpoint writes to or reads from it. Future features (e.g., tagging, versioning metadata) may populate it without a schema migration.

### Prisma Schema

```prisma
model Folder {
  id          String     @id @db.Uuid
  name        String     @db.VarChar(255)
  description String?    @db.Text
  color       String     @default("#1976D2") @db.VarChar(7)
  is_private  Boolean    @default(false) @map("is_private")
  parent_id   String?    @db.Uuid
  created_by  String     @map("created_by") @db.Uuid
  deleted_at  DateTime?  @map("deleted_at") @db.Timestamptz
  created_at  DateTime   @default(now()) @db.Timestamptz
  updated_at  DateTime   @updatedAt @db.Timestamptz

  parent      Folder?    @relation("FolderHierarchy", fields: [parent_id], references: [id])
  children    Folder[]   @relation("FolderHierarchy")
  documents   Document[]
  creator     Admin      @relation(fields: [created_by], references: [id])

  @@index([parent_id])
  @@map("folders")
}

// Case-insensitive per-parent uniqueness on folder name is enforced via a
// partial unique index in the migration (Prisma cannot express `lower(name)`
// or `WHERE deleted_at IS NULL` directly):
//   CREATE UNIQUE INDEX folders_parent_name_unique
//     ON folders (parent_id, lower(name))
//     WHERE deleted_at IS NULL;

model Document {
  id               String    @id @db.Uuid
  title            String    @db.VarChar(255)
  description      String?   @db.Text
  folder_id        String?   @db.Uuid
  file_id          String    @db.Uuid
  assigned_to      String?   @db.Uuid
  is_private       Boolean   @default(false) @map("is_private")
  created_by       String    @map("created_by") @db.Uuid
  metadata         Json?     @db.JsonB
  last_accessed_at DateTime? @map("last_accessed_at") @db.Timestamptz
  deleted_at       DateTime? @db.Timestamptz
  created_at       DateTime  @default(now()) @db.Timestamptz
  updated_at       DateTime  @updatedAt @db.Timestamptz

  folder        Folder?   @relation(fields: [folder_id], references: [id])
  file          File      @relation(fields: [file_id], references: [id])
  assignee      Employee? @relation(fields: [assigned_to], references: [id])
  creator       Admin     @relation(fields: [created_by], references: [id])

  @@index([folder_id])
  @@index([assigned_to])
  @@index([deleted_at])
  @@map("documents")
}
```

> The `File` model (files table) is provided by the storage abstraction module. It stores: `id`, `original_name`, `stored_path`, `mime_type`, `size`, `disk`, `created_at`.

---

## API Endpoints

### Admin Endpoints (guards: `AdminGuard`, `PermissionsGuard` — `JwtAuthGuard` is APP_GUARD, applied globally)

#### Folders

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/folders` | List folders (filterable by parent_id) |
| GET | `/api/v1/admin/folders/:id` | Get folder with children and document count |
| POST | `/api/v1/admin/folders` | Create folder |
| PATCH | `/api/v1/admin/folders/:id` | Update folder (rename, move) |
| DELETE | `/api/v1/admin/folders/:id` | Delete folder (must be empty) |

#### Documents

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/documents` | Paginated document list with filters |
| POST | `/api/v1/admin/documents` | Create document with file upload |
| GET | `/api/v1/admin/documents/:id` | View document detail |
| PATCH | `/api/v1/admin/documents/:id` | Update document metadata |
| DELETE | `/api/v1/admin/documents/:id` | Soft-delete document |
| POST | `/api/v1/admin/documents/:id/restore` | Restore soft-deleted document |
| GET | `/api/v1/admin/documents/:id/download` | Download document file |

#### Admin Query Parameters

**Folders list:** `?parent_id=<uuid>` (if omitted, returns root folders where parent_id is null)

**Documents list:** `?search=contract&folder_id=<uuid>&assigned_to=<uuid>&file_type=pdf&include_deleted=false&sort_by=title&sort_order=asc&page=1&per_page=15`

- `search` — matches against `title`, `description`
- `folder_id` — filter by folder UUID (omit for all folders)
- `assigned_to` — UUID of employee (filter for specific employee's docs)
- `file_type` — filter by file extension (pdf, doc, xls, etc.)
- `include_deleted` — boolean, include soft-deleted docs (default: false)
- `sort_by` — one of: `title`, `created_at`, `updated_at` (default: `created_at`)
- `sort_order` — `asc` or `desc` (default: `desc`)
- `page` — page number (default: 1)
- `per_page` — items per page (default: 15, max: 100)

### Employee Endpoints (guards: `EmployeeGuard` — `JwtAuthGuard` is APP_GUARD, applied globally)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/employee/documents` | List my documents (assigned + shared) |
| GET | `/api/v1/employee/documents/:id` | View document detail |
| GET | `/api/v1/employee/documents/:id/download` | Download document file |

#### Employee Query Parameters

`?search=contract&folder_id=<uuid>&file_type=pdf&sort_by=title&sort_order=desc&page=1&per_page=15`

---

## Resource Shapes

### FolderResource

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "name": "HR Policies",
  "description": "All HR policy documents",
  "color": "#1976D2",
  "is_private": false,
  "parent_id": null,
  "created_by": {
    "id": "aa0e8400-e29b-41d4-a716-446655440010",
    "name": "HR Manager"
  },
  "children_count": 3,
  "documents_count": 12,
  "children": [
    {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "name": "2025 Policies",
      "parent_id": "550e8400-e29b-41d4-a716-446655440000",
      "children_count": 0,
      "documents_count": 5
    }
  ],
  "created_at": "2025-01-15T00:00:00.000Z",
  "updated_at": "2025-01-15T00:00:00.000Z"
}
```

### DocumentResource (Admin)

```json
{
  "id": "770e8400-e29b-41d4-a716-446655440002",
  "title": "Employment Contract",
  "description": "Standard employment contract template",
  "folder": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "HR Policies"
  },
  "file": {
    "id": "880e8400-e29b-41d4-a716-446655440003",
    "original_name": "employment-contract.pdf",
    "mime_type": "application/pdf",
    "size": 245760
  },
  "assigned_to": {
    "id": "990e8400-e29b-41d4-a716-446655440004",
    "name": "Ahmed Essam",
    "employee_id": "EMP005"
  },
  "is_private": false,
  "created_by": {
    "id": "aa0e8400-e29b-41d4-a716-446655440010",
    "name": "HR Manager"
  },
  "metadata": null,
  "last_accessed_at": null,
  "deleted_at": null,
  "created_at": "2025-01-15T00:00:00.000Z",
  "updated_at": "2025-01-15T00:00:00.000Z"
}
```

### DocumentResource (Employee — simplified)

```json
{
  "id": "770e8400-e29b-41d4-a716-446655440002",
  "title": "Employment Contract",
  "description": "Standard employment contract template",
  "folder": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "HR Policies"
  },
  "file": {
    "original_name": "employment-contract.pdf",
    "mime_type": "application/pdf",
    "size": 245760
  },
  "created_at": "2025-01-15T00:00:00.000Z"
}
```

---

## Validation Rules

### Create Folder (`CreateFolderDto`)

| Field | Rules |
|---|---|
| `name` | required, string, maxLength: 255, case-insensitive unique within same `parent_id` (excluding soft-deleted folders) |
| `parent_id` | optional, UUID, must reference existing folder |
| `description` | optional, string, maxLength: 2000 |
| `color` | optional, string, hex color format (e.g., `#1976D2`), maxLength: 7 |
| `is_private` | optional, boolean (default: false) |

### Update Folder (`UpdateFolderDto`)

| Field | Rules |
|---|---|
| `name` | optional, string, maxLength: 255, case-insensitive unique within the folder's (possibly new) `parent_id` (excluding soft-deleted folders) |
| `parent_id` | optional, UUID or null, must reference existing folder, cannot be self, cannot be own descendant (circular reference check), resulting `(parent_id, lower(name))` must remain unique |

### Create Document (`CreateDocumentDto`)

| Field | Rules |
|---|---|
| `title` | required, string, maxLength: 255 |
| `description` | optional, string, maxLength: 2000 |
| `folder_id` | optional, UUID, must reference existing folder |
| `assigned_to` | optional, UUID, must reference existing employee |
| `is_private` | optional, boolean (default: false) |
| `file` | required, file upload, max size: 20MB (20971520 bytes), allowed mimes: application/pdf, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document, application/vnd.ms-excel, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-powerpoint, application/vnd.openxmlformats-officedocument.presentationml.presentation, image/jpeg, image/png, application/zip |

### Update Document (`UpdateDocumentDto`)

| Field | Rules |
|---|---|
| `title` | optional, string, maxLength: 255 |
| `description` | optional, string, maxLength: 2000 |
| `folder_id` | optional, UUID or null, must reference existing folder |
| `assigned_to` | optional, UUID or null, must reference existing employee |

> File cannot be replaced via update. To change the file, delete and re-create the document.

---

## Business Rules

1. **Folder hierarchy:** Folders support unlimited nesting depth via `parent_id` self-reference. Moving a folder cannot create a circular reference (folder cannot become its own ancestor). Folder `name` must be unique (case-insensitive) within the same `parent_id` among non-soft-deleted folders — creating or renaming a folder that collides returns 409 Conflict. Folders with different parents may share a name. Soft-deleted folders are excluded from the uniqueness check (restoring a soft-deleted folder whose name now conflicts returns 409).
2. **Folder deletion:** A folder can only be deleted if it contains zero documents (including soft-deleted) and zero child folders. Return 409 Conflict if non-empty.
3. **Soft delete:** Documents use `deleted_at` column. Soft-deleted documents are excluded from all list queries by default. Admins can include them with `include_deleted=true` and can restore them. The underlying file in storage is NOT removed on soft-delete — it is retained so that `restore` is fully reversible. There is no hard-delete endpoint in this module; permanent file cleanup and orphan purging are out-of-scope.
4. **Employee visibility:** Employees see documents where (`assigned_to = their UUID` OR (`assigned_to IS NULL` AND `Document.is_private = false`)) AND the document's parent folder (traversed to root) has `Folder.is_private = false`. Private documents (`Document.is_private = true`) are only visible to the specifically assigned employee. Private folders (`Folder.is_private = true`) hide ALL contained documents from every employee regardless of `assigned_to` — this is a folder-level override that also applies transitively to all nested child folders. They never see documents assigned to other employees. They never see soft-deleted documents.
5. **File upload:** Files are stored via the storage abstraction (files table). The `file_id` on the document references the file record. The storage service handles disk placement.
6. **File size/type:** Uploads exceeding 20MB or with disallowed MIME types are rejected with 422.
7. **Download:** Both admin and employee download endpoints stream the file from storage with `Content-Type` set to the stored `mime_type` and `Content-Disposition: attachment; filename="<original_name>"` (always attachment — no inline rendering, regardless of MIME type). The `filename` must be RFC 5987-encoded (`filename*=UTF-8''<encoded>`) to correctly handle non-ASCII characters (e.g., Arabic filenames). Employee can only download documents they have access to (assigned or shared).
8. **Allowed extensions:** pdf, doc, docx, xls, xlsx, ppt, pptx, jpg, jpeg, png, zip.
9. **Access tracking:** `Document.last_accessed_at` is updated to the current timestamp ONLY on successful download (`GET :id/download`) by any user (admin or employee). Metadata views (`GET :id`) and list queries do NOT update it. This field is a best-effort audit signal, not a transactional invariant — failure to update it must not fail the download.

---

## Frontend Pages

> Frontend is covered in M24 (Assets & Docs Pages) and M31 (Portal Profile/Docs/Assets). This module is backend only.

---

## Files to Create

> **Canonical list: see [plan.md](./plan.md) §File Inventory.** The plan reconciles this list with the actual codebase conventions (no `modules/` wrapper; DTOs live in `@hrm/dto` not inside the feature module; serializers replace "entities"; test files sit in `tests/` subfolder). The sketch below reflects the original pre-plan intent and is retained only for traceability.

### Backend (NestJS) — pre-plan sketch (SUPERSEDED by plan.md §File Inventory)

```
apps/api/src/document/document.module.ts
apps/api/src/document/document.service.ts
apps/api/src/document/folder.service.ts
apps/api/src/document/document.controller.ts            — Admin document routes
apps/api/src/document/folder.controller.ts              — Admin folder routes
apps/api/src/document/document-employee.controller.ts   — Employee routes
apps/api/src/document/serializers/document.serializer.ts
apps/api/src/document/serializers/folder.serializer.ts
apps/api/src/document/serializers/document-employee.serializer.ts
apps/api/src/document/tests/document.service.spec.ts
apps/api/src/document/tests/folder.service.spec.ts
apps/api/prisma/migrations/YYYYMMDDHHMMSS_create_folders_and_documents/migration.sql
```

DTOs (Zod schemas) live in the shared package, not the feature module:

```
packages/dto/src/document/create-folder.schema.ts
packages/dto/src/document/update-folder.schema.ts
packages/dto/src/document/folder-query.schema.ts
packages/dto/src/document/create-document.schema.ts
packages/dto/src/document/update-document.schema.ts
packages/dto/src/document/document-query.schema.ts
```

Shared API-shape types:

```
packages/types/src/document.ts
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
| `src/storage/storage.service.ts` | File upload, download, and delete operations |
| `src/employee/employee.service.ts` | Validate employee existence for assignment |
| `prisma/schema.prisma` | Add Folder and Document models |

---

## Implementation Steps

1. Add `Folder` and `Document` models to Prisma schema with indexes and relations
2. Run `prisma migrate dev` to generate migration
3. Create `CreateFolderDto`, `UpdateFolderDto`, `QueryFolderDto` with Zod schemas from @hrm/dto
4. Create `CreateDocumentDto`, `UpdateDocumentDto`, `QueryDocumentDto` with Zod schemas from @hrm/dto
5. Create `FolderService` with CRUD, circular reference detection, and empty-check on delete
6. Create `DocumentService` with CRUD, soft-delete, restore, and file upload integration via storage service
7. Implement folder hierarchy: list by parent_id, get folder with children and counts
8. Implement circular reference check: traverse parent chain to ensure no cycles
9. Implement employee document visibility: `assigned_to = user.id OR assigned_to IS NULL`, exclude soft-deleted
10. Implement file download: stream file from storage service with correct Content-Type and Content-Disposition headers
11. Create `FolderController` (admin) — CRUD operations
12. Create `DocumentController` (admin) — CRUD, soft-delete, restore, download
13. Create `DocumentEmployeeController` — list, detail, download (read-only, scoped visibility)
14. Create `DocumentModule` with all controllers and services
15. Register module in `AppModule`
16. Write unit tests for `FolderService` (hierarchy, circular ref prevention, non-empty deletion guard)
17. Write unit tests for `DocumentService` (CRUD, soft-delete/restore, employee visibility filtering)
18. Write e2e tests for admin folder endpoints: CRUD, empty check, 401, 404, 409, 422
19. Write e2e tests for admin document endpoints: CRUD, upload, soft-delete, restore, download, 401, 404, 422
20. Write e2e tests for employee document endpoints: list (assigned + shared), access denied for others, download

---

## Acceptance Criteria

- [ ] `GET /api/v1/admin/folders` returns root folders when no `parent_id` param provided
- [ ] `GET /api/v1/admin/folders?parent_id=<uuid>` returns children of specified folder
- [ ] `GET /api/v1/admin/folders/:id` returns folder with `children`, `children_count`, and `documents_count`
- [ ] `POST /api/v1/admin/folders` creates folder at root or nested under parent
- [ ] `POST /api/v1/admin/folders` returns 404 if `parent_id` references non-existent folder
- [ ] `POST /api/v1/admin/folders` returns 409 if a non-soft-deleted sibling folder already has the same `name` (case-insensitive) under the same `parent_id`
- [ ] `POST /api/v1/admin/folders` allows the same `name` under a different `parent_id`
- [ ] `PATCH /api/v1/admin/folders/:id` can rename folder
- [ ] `PATCH /api/v1/admin/folders/:id` can move folder to different parent
- [ ] `PATCH /api/v1/admin/folders/:id` returns 409 if rename or move would collide with a non-soft-deleted sibling's `name` (case-insensitive) at the target parent
- [ ] `PATCH /api/v1/admin/folders/:id` returns 422 if moving would create circular reference
- [ ] `PATCH /api/v1/admin/folders/:id` returns 422 if `parent_id` is set to the folder's own ID
- [ ] `DELETE /api/v1/admin/folders/:id` deletes empty folder successfully
- [ ] `DELETE /api/v1/admin/folders/:id` returns 409 if folder contains documents
- [ ] `DELETE /api/v1/admin/folders/:id` returns 409 if folder contains child folders
- [ ] `POST /api/v1/admin/documents` creates document with uploaded file stored via storage abstraction
- [ ] `POST /api/v1/admin/documents` returns 422 for files exceeding 20MB
- [ ] `POST /api/v1/admin/documents` returns 422 for disallowed MIME types
- [ ] `POST /api/v1/admin/documents` with `assigned_to` creates individually assigned document
- [ ] `POST /api/v1/admin/documents` without `assigned_to` creates shared document visible to all employees
- [ ] `GET /api/v1/admin/documents` returns paginated list with search and filters
- [ ] `GET /api/v1/admin/documents` excludes soft-deleted documents by default
- [ ] `GET /api/v1/admin/documents?include_deleted=true` includes soft-deleted documents
- [ ] `PATCH /api/v1/admin/documents/:id` updates title, description, folder, and assignment
- [ ] `DELETE /api/v1/admin/documents/:id` sets `deleted_at` timestamp (soft delete)
- [ ] `POST /api/v1/admin/documents/:id/restore` clears `deleted_at` (restores document)
- [ ] After soft-delete, the underlying file is still retrievable via storage; restoring a document makes it downloadable again without re-upload
- [ ] `GET /api/v1/admin/documents/:id/download` streams file with correct Content-Type header and `Content-Disposition: attachment; filename="<original_name>"` (RFC 5987-encoded for non-ASCII)
- [ ] `GET /api/v1/admin/documents/:id/download` updates `last_accessed_at` to the current timestamp on success
- [ ] `GET /api/v1/admin/documents/:id` does NOT update `last_accessed_at`
- [ ] `GET /api/v1/employee/documents` returns documents where `assigned_to = authenticated user` OR `assigned_to IS NULL`
- [ ] `GET /api/v1/employee/documents` never returns documents assigned to other employees
- [ ] `GET /api/v1/employee/documents` never returns soft-deleted documents
- [ ] `GET /api/v1/employee/documents` never returns documents whose parent folder (or any ancestor folder) has `is_private = true`
- [ ] `GET /api/v1/employee/documents/:id` returns 404 if the document's folder (or any ancestor) is private, even when assigned to the employee
- [ ] `GET /api/v1/employee/documents/:id` returns 404 for documents the employee cannot access
- [ ] `GET /api/v1/employee/documents/:id/download` streams file for accessible documents only
- [ ] `GET /api/v1/employee/documents/:id/download` returns 404 for inaccessible documents
- [ ] Unauthenticated requests return 401
- [ ] Non-admin requests to admin endpoints return 403
- [ ] Non-employee requests to employee endpoints return 403
- [ ] Validation errors return 422 with field-level messages in `{ status: false, message, errors }` format
- [ ] All endpoints have unit and e2e tests covering: success, 401, 403, 404, 409, 422

---

## Log

| Date | Event | Notes |
|---|---|---|
