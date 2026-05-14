# Data Model — M11 Document API

**Feature:** 011 — Document API
**Date:** 2026-04-23
**Source of truth:** `apps/api/prisma/schema.prisma` (updated by this feature) + `research.md` (for the partial unique index, which Prisma cannot express directly)

---

## Entities

### `Folder`

Hierarchical container for documents. Admin-managed. Employees never see folders directly (no folder-browsing endpoints for employees); they only see documents.

| Field | Type | Nullable | Default | Notes |
|-------|------|----------|---------|-------|
| `id` | UUID | no | `gen_random_uuid()` (Prisma id injected by IdGeneratorService) | Primary key |
| `name` | `VarChar(255)` | no | — | Folder display name. Case-insensitively unique within the same `parent_id` among non-soft-deleted folders (enforced by partial unique index, see below). |
| `description` | `Text` | yes | `NULL` | Optional long description |
| `color` | `VarChar(7)` | no | `'#1976D2'` | Hex color used for UI theming. Validated by DTO as hex. |
| `is_private` | `Boolean` | no | `false` | Clarification 2026-04-23: when `true`, **all** documents inside this folder (and inside every descendant folder, transitively) are hidden from every employee regardless of the document's `assigned_to` or `is_private`. Admins are unaffected. |
| `parent_id` | UUID | yes | `NULL` | Self-reference to another `Folder`. `NULL` means root folder. Circular references prohibited (enforced by service). |
| `created_by` | UUID | no | — | FK → `admins.id`. Set from `@CurrentUser()` at create time. |
| `deleted_at` | `Timestamptz` | yes | `NULL` | Soft-delete marker (present for future hard/soft-delete of folders; this release does not expose a soft-delete endpoint for folders — only the field is included so the uniqueness index can scope correctly). |
| `created_at` | `Timestamptz` | no | `now()` | Standard audit column (Principle IV) |
| `updated_at` | `Timestamptz` | no | `@updatedAt` | Standard audit column |

**Relations:**
- `parent` → `Folder?` (self, `FolderHierarchy`)
- `children` → `Folder[]` (self, inverse)
- `documents` → `Document[]`
- `creator` → `Admin` (FK `created_by`)

**Indexes:**
- `@@index([parent_id])` — for fast child listing and ancestry walks
- `CREATE UNIQUE INDEX folders_parent_name_unique ON folders (COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name)) WHERE deleted_at IS NULL;` — added **manually** to the migration SQL because Prisma cannot express functional indexes or partial predicates. The `COALESCE` sentinel makes NULL parent_id values collide with each other (root-level folder uniqueness) without requiring `NULLS NOT DISTINCT` (PG >= 15 only) — works on PG >= 12.

**Validation rules (applied by DTO + service):**
- `name`: required, 1–255 chars, case-insensitively unique within `(parent_id, deleted_at IS NULL)`.
- `parent_id` on create: optional UUID; if given, must reference an existing non-soft-deleted `Folder`; else `NULL`.
- `parent_id` on update: optional UUID or `null`; cannot equal the folder's own `id` (self-ref → 422); cannot equal any descendant id (circular ref → 422); result must not collide with the uniqueness index at the target parent.
- `color`: `/^#[0-9A-Fa-f]{6}$/` (7 chars including `#`).
- `description`: optional string, ≤ 2000 chars.

**Lifecycle:**
- Created by admin via `POST /admin/folders`.
- Moved/renamed via `PATCH /admin/folders/:id`.
- Deleted via `DELETE /admin/folders/:id` only when it has zero child folders AND zero documents (including soft-deleted documents — spec §Business Rule 2).
- No soft-delete endpoint for folders in this release; the `deleted_at` column exists to future-proof the uniqueness index.

---

### `Document`

A file + metadata, optionally foldered, optionally assigned to one employee.

| Field | Type | Nullable | Default | Notes |
|-------|------|----------|---------|-------|
| `id` | UUID | no | `gen_random_uuid()` | Primary key |
| `title` | `VarChar(255)` | no | — | Human-readable title. Searched by `?search=` |
| `description` | `Text` | yes | `NULL` | Long description. Searched by `?search=` |
| `folder_id` | UUID | yes | `NULL` | FK → `folders.id`. `NULL` → unfoldered |
| `file_id` | UUID | no | — | FK → `files.id` (storage abstraction). Points to the uploaded binary. |
| `assigned_to` | UUID | yes | `NULL` | FK → `employees.id`. `NULL` → shared with all employees (spec §Business Rule 4). |
| `is_private` | `Boolean` | no | `false` | Only relevant when `assigned_to IS NOT NULL` in combination with shared logic. Per spec: "Private documents (`is_private = true`) are only visible to the specifically assigned employee." |
| `created_by` | UUID | no | — | FK → `admins.id` |
| `metadata` | `JsonB` | yes | `NULL` | Free-form metadata (extensibility; not populated by MVP endpoints) |
| `last_accessed_at` | `Timestamptz` | yes | `NULL` | Updated best-effort on successful download only (spec §Business Rule 9 / Clarification 2026-04-23) |
| `deleted_at` | `Timestamptz` | yes | `NULL` | Soft-delete marker. Set by `DELETE`, cleared by `POST :id/restore`. Non-null rows hidden from all list queries unless `include_deleted=true`. |
| `created_at` | `Timestamptz` | no | `now()` | |
| `updated_at` | `Timestamptz` | no | `@updatedAt` | |

**Relations:**
- `folder` → `Folder?` (FK `folder_id`)
- `file` → `File` (FK `file_id`; storage-abstraction model)
- `assignee` → `Employee?` (FK `assigned_to`)
- `creator` → `Admin` (FK `created_by`)

**Indexes:**
- `@@index([folder_id])`
- `@@index([assigned_to])`
- `@@index([deleted_at])`

**Validation rules (applied by DTO + service):**
- `title`: required, 1–255 chars.
- `description`: optional, ≤ 2000 chars.
- `folder_id`: optional UUID or null; if given, must reference an existing non-soft-deleted `Folder`.
- `assigned_to` (create/update): optional UUID or null; if given, must reference an existing non-soft-deleted `Employee` (via `EmployeeService.findById`).
- `file` (create only): multipart file part, mime ∈ whitelist, size ≤ 20 MB. Two-layer validation (multer + service re-check) per research.md §R8.
- `is_private`: boolean, default `false`.
- Update DTO does NOT accept `file` — file cannot be replaced (spec §Validation Rules). If a `file` part is present on PATCH, reject with 422.

**Lifecycle:**
```
(create)  ──POST──▶ [active]
[active]  ──DELETE──▶  [soft-deleted]  (deleted_at = now())
[soft-deleted]  ──POST :id/restore──▶  [active]  (deleted_at = null)
```
- No hard-delete in this module. File in storage is retained throughout (spec Clarification 2026-04-23).

---

### `File` (existing — storage abstraction, unchanged)

Already defined in `apps/api/prisma/schema.prisma` at line 177. No modifications from M11 except adding the inverse relation:

```prisma
model File {
  // ... existing fields unchanged
  documents  Document[]   // NEW inverse relation added by M11
}
```

**Collection value used by M11:** `'document'` (passed to `StorageService.upload(buffer, mime, 'document', originalName)`).

---

## Derivation Rules

The API returns computed fields that are not stored; they are derived per-request.

### `FolderResource`
- `children_count`: `prisma.folder.count({ where: { parent_id: folder.id, deleted_at: null } })`
- `documents_count`: `prisma.document.count({ where: { folder_id: folder.id, deleted_at: null } })` — excludes soft-deleted for display, even though the delete-empty check includes them.
- `children`: only in the single-folder-detail response (`GET :id`); each child carries its own `children_count` and `documents_count` (one-level deep only, **not** recursive).

### `DocumentResource` (admin)
- Inlines `folder: { id, name }`, `assignee: { id, name, employee_id }`, `creator: { id, name }`, `file: { id, original_name, mime_type, size }`.

### `DocumentResource` (employee)
- Hides `assigned_to`, `is_private`, `created_by`, `metadata`, `deleted_at`, `last_accessed_at`. Returns `folder: { id, name }`, `file: { original_name, mime_type, size }`, and `title`, `description`, `created_at`, `id`.

### Employee visibility filter (research.md §R5)
Composite predicate applied to every employee read:
```
document.deleted_at IS NULL
AND (
  document.assigned_to = :userId
  OR (document.assigned_to IS NULL AND document.is_private = false)
)
AND (
  document.folder_id IS NULL
  OR document.folder_id NOT IN (
    <every folder that has any ancestor with is_private = true>
  )
)
```

---

## Prisma Schema Fragment (drop-in)

The exact schema block to add to `apps/api/prisma/schema.prisma` (position it under a new `// ── M11: Document API ──` heading following the existing section-comment convention):

```prisma
// ── M11: Document API ────────────────────────────────────────────────────────

model Folder {
  id          String     @id @db.Uuid
  name        String     @db.VarChar(255)
  description String?    @db.Text
  color       String     @default("#1976D2") @db.VarChar(7)
  isPrivate   Boolean    @default(false) @map("is_private")
  parentId    String?    @map("parent_id") @db.Uuid
  createdBy   String     @map("created_by") @db.Uuid
  deletedAt   DateTime?  @map("deleted_at") @db.Timestamptz
  createdAt   DateTime   @default(now()) @map("created_at") @db.Timestamptz
  updatedAt   DateTime   @updatedAt @map("updated_at") @db.Timestamptz

  parent      Folder?    @relation("FolderHierarchy", fields: [parentId], references: [id])
  children    Folder[]   @relation("FolderHierarchy")
  documents   Document[]
  creator     Admin      @relation("AdminCreatedFolders", fields: [createdBy], references: [id])

  @@index([parentId])
  @@index([deletedAt])
  @@map("folders")
}
// NOTE: Add to the migration SQL manually (Prisma cannot express):
//   CREATE UNIQUE INDEX folders_parent_name_unique
//     ON folders (parent_id, lower(name))
//     NULLS NOT DISTINCT
//     WHERE deleted_at IS NULL;

model Document {
  id              String    @id @db.Uuid
  title           String    @db.VarChar(255)
  description     String?   @db.Text
  folderId        String?   @map("folder_id") @db.Uuid
  fileId          String    @map("file_id") @db.Uuid
  assignedTo      String?   @map("assigned_to") @db.Uuid
  isPrivate       Boolean   @default(false) @map("is_private")
  createdBy       String    @map("created_by") @db.Uuid
  metadata        Json?
  lastAccessedAt  DateTime? @map("last_accessed_at") @db.Timestamptz
  deletedAt       DateTime? @map("deleted_at") @db.Timestamptz
  createdAt       DateTime  @default(now()) @map("created_at") @db.Timestamptz
  updatedAt       DateTime  @updatedAt @map("updated_at") @db.Timestamptz

  folder          Folder?   @relation(fields: [folderId], references: [id])
  file            File      @relation(fields: [fileId], references: [id])
  assignee        Employee? @relation("EmployeeAssignedDocuments", fields: [assignedTo], references: [id])
  creator         Admin     @relation("AdminCreatedDocuments", fields: [createdBy], references: [id])

  @@index([folderId])
  @@index([assignedTo])
  @@index([deletedAt])
  @@map("documents")
}
```

Inverse relations to add on **existing** models (one-line additions, no other fields touched):

```prisma
// In model Admin:
createdFolders    Folder[]    @relation("AdminCreatedFolders")
createdDocuments  Document[]  @relation("AdminCreatedDocuments")

// In model Employee:
assignedDocuments Document[]  @relation("EmployeeAssignedDocuments")

// In model File:
documents         Document[]
```

**Naming note:** Prisma models use `camelCase` field names mapped to `snake_case` DB columns via `@map`. The spec uses snake_case throughout (e.g., `is_private`, `parent_id`) — those are the DB column names. TypeScript code will see `isPrivate`, `parentId`, etc. Serializers translate back to snake_case for API responses (matching the spec's Resource Shapes).

---

## Migration Checklist

1. Run `pnpm --filter api prisma migrate dev --create-only --name create_folders_and_documents` to scaffold the migration.
2. Open the generated `migration.sql` and **append** at the bottom:
   ```sql
   CREATE UNIQUE INDEX folders_parent_name_unique
     ON folders (COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name))
     WHERE deleted_at IS NULL;
   ```
3. Run `pnpm --filter api prisma migrate dev` to apply.
4. Run `pnpm --filter api prisma generate` (usually automatic with `migrate dev`) to regenerate the Prisma Client types.
5. Commit both the schema change and the migration file.
6. Verify: `pnpm --filter api test` still green; manually query `SELECT indexname FROM pg_indexes WHERE tablename = 'folders';` to confirm the partial unique index exists.
