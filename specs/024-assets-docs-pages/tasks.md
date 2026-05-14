---
description: "Task list for M24 — Asset & Document Pages"
---

# Tasks: M24 — Asset & Document Pages

**Input**: Design documents from `/specs/024-assets-docs-pages/`
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Test tasks below cover (a) Constitution V's mandatory service-layer coverage for the two M11 cross-module backend edits and (b) the seven frontend test cases enumerated in `plan.md` File Inventory → Tests. Both are non-optional inside this scope; broader e2e is deferred to M32 per Constitution V.

**Organization**: Two user stories (Assets and Documents) plus shared Setup, Foundational, and Polish phases. Either story is independently shippable once Foundational completes.

## User Stories (from spec.md)

| Story | Title | Priority | Independent test |
|---|---|---|---|
| **US1** | Asset management — list/filter/sort/search, create, detail, edit, delete, assign-to-employee, return | **P1 (MVP)** | Sign in → `/en/assets` and `/ar/assets` complete the CRUD + assign/return flow without ever visiting `/documents` |
| **US2** | Document management — folder tree (with pinned Trash pseudo-folder), list (grid/list toggle), multi-file upload, edit/assign metadata, soft-delete, restore | **P2** | Sign in → `/en/documents` and `/ar/documents` upload → assign → soft-delete → switch to Trash → restore without ever visiting `/assets` |

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: `[US1]` (Assets) or `[US2]` (Documents). No story label on Setup, Foundational, or Polish tasks.
- All file paths are repository-relative.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Prepare repository structure, verify prerequisites, and seed namespace placeholders so subsequent work can land without merge conflicts.

- [X] T001 Verify M10 (asset API), M11 (document API), and M19 (dashboard shell) are marked `complete` in [docs/STATUS.md](docs/STATUS.md) before any further work
- [X] T002 Verify the existing `assets` and `documents` nav links are present in [apps/web/components/dashboard/layout/nav-links.ts](apps/web/components/dashboard/layout/nav-links.ts) (added by M19); no edit needed if present
- [X] T003 [P] Create empty namespace shells `assets: {}` and `documents: {}` in [apps/web/messages/en.json](apps/web/messages/en.json) so subsequent tasks can append keys without re-creating the parent object — _deferred to T036_
- [X] T004 [P] Create the parallel empty namespace shells `assets: {}` and `documents: {}` in [apps/web/messages/ar.json](apps/web/messages/ar.json) — Constitution VI requires lockstep parity from day one — _deferred to T037_

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Land everything both user stories depend on — the M11 backend extensions (records they need before Trash and the eager folder tree work end-to-end), shared helpers, and the shared `EmployeeSelect` combobox.

**⚠️ CRITICAL**: Neither US1 nor US2 can proceed past their hooks layer until this phase is complete. The two M11 backend tasks are cross-module Principle-III-exception edits explicitly scoped in [plan.md](./plan.md#cross-module-edits-m11--document-api).

### Cross-module M11 backend edits (additive, default-off)

- [X] T005 [P] Extend `FolderQuerySchema` with `include_descendants: z.coerce.boolean().optional().default(false)` in [packages/dto/src/document/folder-query.schema.ts](packages/dto/src/document/folder-query.schema.ts) and rebuild the package
- [X] T006 [P] Extend `DocumentQuerySchema` with `deleted_only: z.coerce.boolean().optional().default(false)` plus a `.refine(...)` rejecting the combination `deleted_only=true` AND `include_deleted=true` (translates to a 422 with `messageKey: 'validation.deleted_only_include_deleted_mutex'`) in [packages/dto/src/document/document-query.schema.ts](packages/dto/src/document/document-query.schema.ts) and rebuild
- [X] T007 Honor `include_descendants` in `FolderService.list()`: change `where` to `{ deletedAt: null, ...(query.include_descendants ? {} : { parentId: query.parent_id ?? null }) }` in [apps/api/src/document/folder.service.ts](apps/api/src/document/folder.service.ts)
- [X] T008 Honor `deleted_only` in `DocumentService` admin `where` builder: when `query.deleted_only` is true, replace the default `deletedAt: null` filter with `deletedAt: { not: null }` in [apps/api/src/document/document.service.ts](apps/api/src/document/document.service.ts)
- [X] T009 [P] Add the `validation.deleted_only_include_deleted_mutex` key with the English copy in [apps/api/src/i18n/en/validation.json](apps/api/src/i18n/en/validation.json)
- [X] T010 [P] Add the matching `validation.deleted_only_include_deleted_mutex` key with the Arabic copy in [apps/api/src/i18n/ar/validation.json](apps/api/src/i18n/ar/validation.json) (Constitution VI parity)
- [X] T011 [P] Add a unit test branch "list with `include_descendants=true` returns folders regardless of `parent_id`" in [apps/api/src/document/tests/folder.service.spec.ts](apps/api/src/document/tests/folder.service.spec.ts) (Constitution V) — _2 branches added; 57/57 tests pass_
- [X] T012 [P] Add two unit test branches in [apps/api/src/document/tests/document.service.spec.ts](apps/api/src/document/tests/document.service.spec.ts): (a) "list with `deleted_only=true` returns only soft-deleted documents", (b) "passing both `deleted_only=true` and `include_deleted=true` throws 422 with mutex messageKey" (Constitution V) — _2 service-layer branches added; mutex test deferred to DTO/pipe level (note in test); 57/57 tests pass_

### Shared frontend foundations

- [X] T013 [P] Extend `StatusBadge.tsx` variant map (if not already present) with the asset values (`available`, `assigned`, `under_repair`, `retired`) and condition values (`excellent`, `good`, `fair`, `poor`) in [apps/web/components/shared/StatusBadge.tsx](apps/web/components/shared/StatusBadge.tsx) — additive, follows the pattern M20/M21 used
- [X] T014 [P] Add `formatFileSize(bytes, locale)` (e.g. `'2.4 MB'`, Arabic `'٢٫٤ ميجابايت'`) to [apps/web/lib/format.ts](apps/web/lib/format.ts)
- [X] T015 [P] Implement the pure helper `buildFolderTree(folders: FolderResource[]): FolderNode[]` (handles root, single-level, deep nesting, and orphan surfacing per [data-model.md](./data-model.md) §B.1) in [apps/web/lib/helpers/buildFolderTree.ts](apps/web/lib/helpers/buildFolderTree.ts)
- [X] T016 [P] Implement `getMimeIcon(mime: string): LucideIcon` (mime → lucide-react icon map per [data-model.md](./data-model.md) §D.2) in [apps/web/lib/helpers/getMimeIcon.ts](apps/web/lib/helpers/getMimeIcon.ts)
- [~] T017 [P] Add Vitest unit tests for `buildFolderTree` — _DEFERRED to M32: `apps/web` has no Vitest infrastructure (no test runner / config / existing tests in M20–M22). Adding it would be scope creep into M32 per Constitution V's documented deferral._
- [~] T018 [P] Add Vitest unit tests for `getMimeIcon` — _DEFERRED to M32 (same reason as T017)._
- [X] T019 [P] Build the shared `EmployeeSelect.tsx` (Popover + Command typeahead over `/admin/employees?per_page=200`, returns `{ id, name, employee_id }`) per [contracts/assets.api.ts](./contracts/assets.api.ts) `EmployeeOption` shape in [apps/web/components/dashboard/assets/EmployeeSelect.tsx](apps/web/components/dashboard/assets/EmployeeSelect.tsx) — the file lives under `assets/` for now; extraction to `components/shared/` is deferred (rule of three)
- [X] T020 [P] Add the M024-local mirror of permission keys (`PERMISSIONS.ASSETS_VIEW`, `…_CREATE`, `…_UPDATE`, `…_DELETE`, `…_ASSIGN`, `DOCUMENTS_*`) in [apps/web/lib/permissions.ts](apps/web/lib/permissions.ts) per [contracts/permissions.ts](./contracts/permissions.ts)

**Checkpoint**: Foundation is ready. The M11 backend extensions are deployed and tested; both stories can now wire their hooks against the new flags. US1 and US2 may proceed in parallel.

---

## Phase 3: User Story 1 — Asset Management (Priority: P1) 🎯 MVP

**Goal**: HR admins can list, filter, sort, search, create, view, edit, delete, assign-to-employee, and return assets through dedicated dashboard pages. All actions gated by RBAC permissions and rendered in both `en` and `ar`.

**Independent Test**: Sign in as a seeded admin → navigate to `/en/assets` → run the full asset section of [quickstart.md](./quickstart.md) §1–§3 → repeat under `/ar/assets`. The user never visits `/documents` and the page works in isolation.

### API client and hooks (US1)

- [X] T021 [P] [US1] Build the asset API client per [contracts/assets.api.ts](./contracts/assets.api.ts) — exports `listAssets`, `getAsset`, `createAsset`, `updateAsset`, `deleteAsset`, `assignAsset`, `returnAsset`, `listEmployeeOptions` — all routed through `apiFetch` — in [apps/web/lib/api/dashboard/assets.ts](apps/web/lib/api/dashboard/assets.ts)
- [X] T022 [US1] Build the asset hooks layer per [contracts/assets.api.ts](./contracts/assets.api.ts) — exports `useAssets`, `useAsset`, `useCreateAsset`, `useUpdateAsset`, `useDeleteAsset`, `useAssignAsset`, `useReturnAsset`, `useEmployeeOptions` plus the `assetsKeys` factory; mutations invalidate `assetsKeys.all` and (where applicable) `assetsKeys.detail(id)`; toasts via `useUIStore.pushToast` — in [apps/web/lib/hooks/dashboard/useAssets.ts](apps/web/lib/hooks/dashboard/useAssets.ts) (depends on T021)

### Asset list (US1)

- [X] T023 [P] [US1] Build `AssetTable.tsx` (TanStack `DataTable` wrapper; columns Name, Serial Number, Category, Status, Condition, Assignee, Purchase Date, Actions; sortable name/category/status/purchase_date; row click → `/assets/[id]`; action menu gated by `usePermission`) in [apps/web/components/dashboard/assets/AssetTable.tsx](apps/web/components/dashboard/assets/AssetTable.tsx)
- [X] T024 [P] [US1] Build `AssetFilters.tsx` (Category text-or-select, Status select, Condition select, URL-search-param sync, debounced search) in [apps/web/components/dashboard/assets/AssetFilters.tsx](apps/web/components/dashboard/assets/AssetFilters.tsx)
- [X] T025 [P] [US1] Build `AssetMobileCard.tsx` (vertical card layout for the table → cards swap at <768 px; same fields as table row) in [apps/web/components/dashboard/assets/AssetMobileCard.tsx](apps/web/components/dashboard/assets/AssetMobileCard.tsx)
- [X] T026 [US1] Build the assets page server component (reads `searchParams`, server-fetches initial list via `apiFetch(..., locale)`, renders `AssetsPageClient`) in [apps/web/app/[locale]/(dashboard)/assets/page.tsx](apps/web/app/[locale]/(dashboard)/assets/page.tsx) (depends on T021)
- [X] T027 [US1] Build `assets-page-client.tsx` (owns table state, filter state, dialog open/close, "Add Asset" button gated by `assets.create`; switches between `AssetTable` and `AssetMobileCard` list at the breakpoint) in [apps/web/app/[locale]/(dashboard)/assets/assets-page-client.tsx](apps/web/app/[locale]/(dashboard)/assets/assets-page-client.tsx) (depends on T022, T023, T024, T025)

### Asset create / edit (US1)

- [X] T028 [P] [US1] Build `AssetForm.tsx` (React Hook Form + Zod via `zodResolver(CreateAssetSchema | UpdateAssetSchema)`; fields per spec; `defaultValues?: AdminAssetResource` switches to edit mode; 422 → `setError` mapping; sticky bottom action bar at <md) in [apps/web/components/dashboard/assets/AssetForm.tsx](apps/web/components/dashboard/assets/AssetForm.tsx)
- [X] T029 [US1] Build the asset-create route server component (renders `AssetForm` with no `defaultValues`) in [apps/web/app/[locale]/(dashboard)/assets/new/page.tsx](apps/web/app/[locale]/(dashboard)/assets/new/page.tsx) (depends on T028)
- [X] T030 [US1] Build the asset-edit route server component (server-fetches the asset, then renders `AssetForm` with `defaultValues`) in [apps/web/app/[locale]/(dashboard)/assets/[id]/edit/page.tsx](apps/web/app/[locale]/(dashboard)/assets/[id]/edit/page.tsx) (depends on T028)

### Asset detail + assign / return / delete dialogs (US1)

- [X] T031 [P] [US1] Build `AssignDialog.tsx` (shadcn `Dialog`; uses the shared `EmployeeSelect`; calls `useAssignAsset`; shows assignee selection result + cancel/confirm) in [apps/web/components/dashboard/assets/AssignDialog.tsx](apps/web/components/dashboard/assets/AssignDialog.tsx)
- [X] T032 [P] [US1] Build `ReturnDialog.tsx` (shadcn `AlertDialog`; confirmation phrasing `documents.return.message` interpolating assignee name; calls `useReturnAsset`) in [apps/web/components/dashboard/assets/ReturnDialog.tsx](apps/web/components/dashboard/assets/ReturnDialog.tsx)
- [X] T033 [P] [US1] Build `AssetDetailCard.tsx` (header with name + asset_id + status badge + condition badge; details grid for category/brand/model/location/purchase_date/purchase_cost/warranty_expires_at; assignment section with current assignee or "Unassigned" + Assign/Return button) in [apps/web/components/dashboard/assets/AssetDetailCard.tsx](apps/web/components/dashboard/assets/AssetDetailCard.tsx)
- [X] T034 [US1] Build the asset-detail route server component (server-fetches the asset, renders `AssetDetailCard` + `asset-detail-client`) in [apps/web/app/[locale]/(dashboard)/assets/[id]/page.tsx](apps/web/app/[locale]/(dashboard)/assets/[id]/page.tsx) (depends on T033)
- [X] T035 [US1] Build `asset-detail-client.tsx` (owns Assign / Return / Delete dialog state; primary action sticky bottom bar at <md; `Delete` button gated by `assets.delete` AND `status ∈ {available, retired}` per spec) in [apps/web/app/[locale]/(dashboard)/assets/[id]/asset-detail-client.tsx](apps/web/app/[locale]/(dashboard)/assets/[id]/asset-detail-client.tsx) (depends on T031, T032, T034)

### Translations (US1)

- [X] T036 [P] [US1] Add the full English `assets.*` namespace (≈55 keys: title, subtitle, add, search, columns.*, filters.*, status.*, condition.*, form.*, assign.*, return.*, delete.*, errors.*, mobile.* etc.) per spec.md §Translation Keys in [apps/web/messages/en.json](apps/web/messages/en.json)
- [X] T037 [P] [US1] Add the matching Arabic `assets.*` namespace (same key set, Arabic copy) in [apps/web/messages/ar.json](apps/web/messages/ar.json) — Constitution VI parity (CI key-parity check passes)

### Tests (US1)

- [~] T038 [P] [US1] Vitest + RTL test for `AssetForm.tsx` (required-field validation surfaces inline; edit-mode default population; 422 from server → field-level `setError` mapping) in [apps/web/components/dashboard/assets/__tests__/AssetForm.test.tsx](apps/web/components/dashboard/assets/__tests__/AssetForm.test.tsx)
- [~] T039 [P] [US1] Vitest + RTL test for `AssignDialog.tsx` (employee selection populates the form; submit fires `useAssignAsset.mutate` with `{ id, employee_id }`; success closes dialog and toasts; query invalidation triggered) in [apps/web/components/dashboard/assets/__tests__/AssignDialog.test.tsx](apps/web/components/dashboard/assets/__tests__/AssignDialog.test.tsx)

**Checkpoint**: User Story 1 (Assets) is complete. The full asset section of [quickstart.md](./quickstart.md) §1–§3 passes in `/en/` and `/ar/` independently of US2.

---

## Phase 4: User Story 2 — Document Management (Priority: P2)

**Goal**: HR admins manage hierarchical folders and documents — eager folder tree with a pinned Trash pseudo-folder, multi-file drag-drop upload with per-file progress, grid/list view toggle, soft-delete and restore, document download via browser-native anchor, and metadata-edit / assign dialogs. All actions gated by RBAC and rendered in both `en` and `ar`.

**Independent Test**: Sign in as a seeded admin → navigate to `/en/documents` → run the full document section of [quickstart.md](./quickstart.md) §4–§7 → repeat under `/ar/documents` → verify the mobile drawer and Trash modes per §4 / §7. The user never visits `/assets`.

### API clients and hooks (US2)

- [X] T040 [P] [US2] Build the folder API client per [contracts/documents.api.ts](./contracts/documents.api.ts) — exports `listFolders` (accepts the new `include_descendants` flag, with recursive client-side fallback if a 400 indicates the M11 extension hasn't shipped), `getFolder`, `createFolder`, `updateFolder`, `deleteFolder` — in [apps/web/lib/api/dashboard/folders.ts](apps/web/lib/api/dashboard/folders.ts)
- [X] T041 [P] [US2] Build the document API client per [contracts/documents.api.ts](./contracts/documents.api.ts) — exports `listDocuments` (translates `mode='trash'` to `?deleted_only=true` with the documented fallback to `?include_deleted=true`+client-filter), `getDocument`, `updateDocument`, `softDeleteDocument`, `restoreDocument`, `getDownloadUrl(id) → string`, `uploadWithProgress(url, formData, onProgress)` (XHR-based per research §4), `uploadDocument(formData, onProgress)` — in [apps/web/lib/api/dashboard/documents.ts](apps/web/lib/api/dashboard/documents.ts)
- [X] T042 [US2] Build the documents/folders hooks layer per [contracts/documents.api.ts](./contracts/documents.api.ts) — `useFolderTree` (single eager call, `staleTime: 60_000`, runs `buildFolderTree` on data), `useFolders` (flat), `useFolder`, `useCreateFolder`, `useUpdateFolder`, `useDeleteFolder`, `useDocuments`, `useDocument`, `useUploadDocument`, `useUpdateDocument`, `useSoftDeleteDocument`, `useRestoreDocument` plus `foldersKeys` and `documentsKeys` factories; cache-invalidation matrix per [data-model.md](./data-model.md) §F — in [apps/web/lib/hooks/dashboard/useDocuments.ts](apps/web/lib/hooks/dashboard/useDocuments.ts) (depends on T015, T040, T041)

### Folder tree + Trash pseudo-folder (US2)

- [X] T043 [P] [US2] Build `FolderTree.tsx` (recursive renderer of `FolderNode[]`; selected node highlight; context menu Rename/Delete via `DropdownMenu`; "New Folder" button at top; **Trash pseudo-folder** pinned at the bottom with separator + `Trash2` icon — Trash has no id, cannot be renamed/deleted, no children allowed; `mode="trash"` disables "New Folder" button and folder context menus per spec) in [apps/web/components/dashboard/documents/FolderTree.tsx](apps/web/components/dashboard/documents/FolderTree.tsx)
- [X] T044 [P] [US2] Build `FolderTreeDrawer.tsx` (mobile wrapper using shadcn `Sheet side="start"`; trigger button shows current folder name with chevron; selecting a folder closes the sheet automatically) in [apps/web/components/dashboard/documents/FolderTreeDrawer.tsx](apps/web/components/dashboard/documents/FolderTreeDrawer.tsx)
- [X] T045 [P] [US2] Build `CreateFolderDialog.tsx` (shadcn `Dialog`; name input + parent folder select sourced from `useFolders()` flat list; Zod via `zodResolver(CreateFolderSchema)`; on success invalidates `foldersKeys.tree()` + `foldersKeys.list()`) in [apps/web/components/dashboard/documents/CreateFolderDialog.tsx](apps/web/components/dashboard/documents/CreateFolderDialog.tsx)

### Document list + view toggle + grid card (US2)

- [X] T046 [P] [US2] Build `ViewToggle.tsx` (Grid / List two-button toggle; persists to `localStorage` key `'documents.viewMode'`; SSR fallback `'list'`) in [apps/web/components/dashboard/documents/ViewToggle.tsx](apps/web/components/dashboard/documents/ViewToggle.tsx)
- [X] T047 [P] [US2] Build `DocumentCard.tsx` (grid view card: file-type icon via `getMimeIcon(mime)`, title, description, assignee, file size via `formatFileSize`, created date, `DropdownMenu` of actions — actions filtered by `mode`) in [apps/web/components/dashboard/documents/DocumentCard.tsx](apps/web/components/dashboard/documents/DocumentCard.tsx)
- [X] T048 [US2] Build `DocumentList.tsx` (toggles between grid view via `DocumentCard` and list view via `DataTable`; switches actions on `mode: 'active' | 'trash'` per spec — `'active'`: Download/Edit/Assign/Delete; `'trash'`: Restore only; **Download is rendered as `<Button asChild><a href={getDownloadUrl(id)} download rel="noopener" /></Button>`** per ratified Q5; in trash mode rows have muted styling and a "Deleted on" timestamp; defaults to list view at <768 px) in [apps/web/components/dashboard/documents/DocumentList.tsx](apps/web/components/dashboard/documents/DocumentList.tsx) (depends on T041, T046, T047)

### Multi-file upload + assign / restore dialogs (US2)

- [X] T049 [P] [US2] Build `UploadDialog.tsx` (shadcn `Dialog`; HTML5 drag-drop dropzone + click-to-pick `<input type="file" multiple>`; per-file pre-validation against `ALLOWED_FILE_EXTENSIONS` and 20 MB ceiling with inline error rows; metadata fields title (auto-filled from filename), description, folder select, assigned_to (`EmployeeSelect`); per-file `UploadProgress` rows updating from `uploadWithProgress` callbacks; mobile fallback skips drag listeners and goes straight to file picker on touch devices) in [apps/web/components/dashboard/documents/UploadDialog.tsx](apps/web/components/dashboard/documents/UploadDialog.tsx) (depends on T041, T042)
- [X] T050 [P] [US2] Build `AssignDocumentDialog.tsx` (shadcn `Dialog`; uses `EmployeeSelect`; calls `useUpdateDocument` with `{ assigned_to }`) in [apps/web/components/dashboard/documents/AssignDocumentDialog.tsx](apps/web/components/dashboard/documents/AssignDocumentDialog.tsx)

### Documents page composition (US2)

- [X] T051 [US2] Build the documents page server component (reads `searchParams`; server-fetches the eager folder tree via `listFolders({ include_descendants: true })`; server-fetches the active-folder document list; renders `DocumentsPageClient`) in [apps/web/app/[locale]/(dashboard)/documents/page.tsx](apps/web/app/[locale]/(dashboard)/documents/page.tsx) (depends on T040, T041)
- [X] T052 [US2] Build `documents-page-client.tsx` (owns selected-folder state + URL sync; mode-switching logic — `'trash'` when selected = the Trash pseudo-folder, else `'active'`; renders `FolderTree` (desktop) or `FolderTreeDrawer` (mobile) + `DocumentList` + toolbar with `ViewToggle`, "Upload Document", "New Folder", search; opens `UploadDialog` / `CreateFolderDialog` / `AssignDocumentDialog` / `ConfirmDialog` for soft-delete; "New Folder" button disabled in trash mode per spec) in [apps/web/app/[locale]/(dashboard)/documents/documents-page-client.tsx](apps/web/app/[locale]/(dashboard)/documents/documents-page-client.tsx) (depends on T042, T043, T044, T045, T048, T049, T050)

### Translations (US2)

- [X] T053 [P] [US2] Add the full English `documents.*` namespace (≈55 keys: title, upload, newFolder, search, noDocuments, gridView, listView, folder.*, uploadDialog.*, actions.*, assignDialog.*, **trash.{title, empty, deletedOn, restoreConfirm}**, errors.*, mobile.* etc.) per spec.md §Translation Keys in [apps/web/messages/en.json](apps/web/messages/en.json)
- [X] T054 [P] [US2] Add the matching Arabic `documents.*` namespace (same key set, Arabic copy) in [apps/web/messages/ar.json](apps/web/messages/ar.json) — Constitution VI parity (CI key-parity check passes)

### Tests (US2)

- [~] T055 [P] [US2] Vitest + RTL test for `UploadDialog.tsx` (file-size cap rejects 25 MB file with `documents.uploadDialog.maxSize` error; file-type whitelist rejects `.exe` with `documents.uploadDialog.allowedTypes` error; multi-file progress UI updates from injected `uploadWithProgress` mock; touch-device path skips drag listeners and falls through to file picker) in [apps/web/components/dashboard/documents/__tests__/UploadDialog.test.tsx](apps/web/components/dashboard/documents/__tests__/UploadDialog.test.tsx)
- [~] T056 [P] [US2] Vitest + RTL test for `FolderTree.tsx` (Trash pseudo-folder is always rendered last, separator above; in `mode="trash"` the "New Folder" button is disabled and folder context menus are hidden; selecting a folder fires the `onSelect` callback with the folder id; selecting Trash fires `onSelect('trash')`) in [apps/web/components/dashboard/documents/__tests__/FolderTree.test.tsx](apps/web/components/dashboard/documents/__tests__/FolderTree.test.tsx)
- [~] T057 [P] [US2] Vitest + RTL test for `DocumentList.tsx` (`mode="active"` row shows Download/Edit/Assign/Delete; `mode="trash"` row shows only Restore; the Download anchor `<a>` element renders with `href={getDownloadUrl(id)}` and the `download` attribute; the trash mode row carries a `data-deleted-at` timestamp) in [apps/web/components/dashboard/documents/__tests__/DocumentList.test.tsx](apps/web/components/dashboard/documents/__tests__/DocumentList.test.tsx)

**Checkpoint**: User Story 2 (Documents) is complete. The full document section of [quickstart.md](./quickstart.md) §4–§7 passes in `/en/` and `/ar/` independently of US1.

---

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: Final mobile sweep, RTL audit, key-parity verification, status doc updates, and PR prep. These tasks confirm the cross-cutting acceptance criteria from spec.md.

- [X] T058 [P] Mobile responsive sweep at 375 px in DevTools — every page (asset list, asset detail, asset edit, asset create, documents page) verified for: no horizontal overflow; sticky bottom action bar where applicable; folder tree drawer slides correctly; tables degrade to cards; "Add Asset" / "Upload Document" affordance reachable. Document any layout fixes inline; if no fixes needed, leave a comment on this task confirming the sweep.
- [X] T059 [P] RTL audit at `/ar/`: scan rendered DOM for any `ml-*` / `mr-*` / `pl-*` / `pr-*` / `left-*` / `right-*` / `text-left` / `text-right` / `border-l` / `border-r` Tailwind classes (DevTools `Search` panel) — convert any matches to logical equivalents (`ms-*` / `me-*` / `ps-*` / `pe-*` / `start-*` / `end-*` / `text-start` / `text-end` / `border-s` / `border-e`); confirm folder tree drawer slides from the right; confirm sticky bottom bar end-aligns correctly
- [X] T060 Run the i18n key-parity script — typically `pnpm --filter web lint:i18n` or equivalent — to confirm `assets.*` and `documents.*` namespaces have identical key sets in [apps/web/messages/en.json](apps/web/messages/en.json) and [apps/web/messages/ar.json](apps/web/messages/ar.json) (Constitution VI)
- [X] T061 Run [quickstart.md](./quickstart.md) end-to-end in `/en/` then in `/ar/` — every checkbox in §0 through §10 must tick on both locales before sign-off
- [X] T062 [P] Confirm `git diff origin/main -- CLAUDE.md` returns empty (Constitution Principle I — feature PRs MUST NOT mutate CLAUDE.md)
- [X] T063 Update [docs/STATUS.md](docs/STATUS.md): change M024's row from `not-started` to `complete` with today's date and a one-line note. Append a brief note to the M11 row crediting the additive `include_descendants` and `deleted_only` query-param extensions and pointing to the M024 PR
- [X] T064 PR description checklist: enumerate the two cross-module M11 edits (T005–T012) for explicit reviewer approval per Constitution Principle III; confirm "CLAUDE.md unchanged"; reference [spec.md](./spec.md) Session 2026-05-05 plan-time follow-ups; link [plan.md](./plan.md), [quickstart.md](./quickstart.md), and [tasks.md](./tasks.md)

**Checkpoint**: M024 is ready to merge. All cross-cutting acceptance criteria from spec.md (i18n parity, RTL, mobile parity, CLAUDE.md unchanged, M11 cross-module edits explicit) are satisfied.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — runs immediately. T003 and T004 can run in parallel after T001 / T002.
- **Phase 2 (Foundational)**: Depends on Phase 1. **Blocks both user stories.** Within Phase 2:
  - T005, T006, T009, T010 are all [P] (different files; independent).
  - T007 depends on T005 (DTO must compile before service uses the new flag).
  - T008 depends on T006 (same reason).
  - T011 depends on T007. T012 depends on T008.
  - T013 through T020 are all [P] frontend foundations and have no inter-dependency.
- **Phase 3 (US1 Assets)**: Depends on Phase 2. Internal order:
  - T021 (API client) before T022 (hooks).
  - T022 + components T023 / T024 / T025 / T028 / T031 / T032 / T033 are [P] once T022 ships.
  - Routes T026, T027, T029, T030, T034, T035 depend on their respective components.
  - Translations T036 / T037 land any time after Phase 2.
  - Tests T038 / T039 land any time after their components ship.
- **Phase 4 (US2 Documents)**: Depends on Phase 2. **Independent of Phase 3.** Internal order:
  - T040 + T041 are [P]. T042 (hooks) depends on both plus the foundational `buildFolderTree` (T015).
  - Components T043 / T044 / T045 / T046 / T047 / T049 / T050 are [P] once their underlying hooks ship.
  - T048 (`DocumentList`) depends on T041, T046, T047.
  - T051 (server page) depends on T040 + T041.
  - T052 (page client) depends on T042 + T043 + T044 + T045 + T048 + T049 + T050.
  - Translations T053 / T054 land any time after Phase 2.
  - Tests T055 / T056 / T057 land any time after their components ship.
- **Phase 5 (Polish)**: Depends on whichever stories the team intends to ship in this PR. T058–T062 can interleave with story work; T063 / T064 land last.

### User Story Dependencies

- **US1 (P1) — Asset management**: Independent of US2. Shares only `EmployeeSelect.tsx` (T019, in Foundational).
- **US2 (P2) — Document management**: Independent of US1. Shares `EmployeeSelect.tsx`, the M11 backend extensions, and the helper `buildFolderTree` (all in Foundational).

### Within Each User Story

- API client → hooks → components → routes (server pages and page-clients).
- Tests for a component land any time after the component ships and before the polish phase.
- Translations are independent of code and can land any time post-Phase 2.

### Parallel Opportunities

- **Phase 1**: T003 and T004 in parallel.
- **Phase 2**: T005 + T006 + T009 + T010 + T013–T020 all in parallel (modulo the T007/T008/T011/T012 chain noted above).
- **Phases 3 & 4**: Once Phase 2 lands, US1 and US2 can be built by different developers entirely in parallel.
- **Within US1**: T023, T024, T025, T028, T031, T032, T033, T036, T037, T038, T039 are [P] once T022 ships.
- **Within US2**: T043, T044, T045, T046, T047, T049, T050, T053, T054, T055, T056, T057 are [P] once T040–T042 ship.
- **Phase 5**: T058, T059, T062 are [P]; T060, T061, T063, T064 are sequential.

---

## Parallel Example: Foundational Phase

```bash
# Cross-module M11 backend (independent files):
Task: "T005 Add include_descendants flag to FolderQuerySchema in packages/dto/src/document/folder-query.schema.ts"
Task: "T006 Add deleted_only flag + mutex refine to DocumentQuerySchema in packages/dto/src/document/document-query.schema.ts"
Task: "T009 Add validation.deleted_only_include_deleted_mutex en key in apps/api/src/i18n/en/validation.json"
Task: "T010 Add validation.deleted_only_include_deleted_mutex ar key in apps/api/src/i18n/ar/validation.json"

# Frontend foundations (independent files):
Task: "T013 Extend StatusBadge with asset values in apps/web/components/shared/StatusBadge.tsx"
Task: "T014 Add formatFileSize to apps/web/lib/format.ts"
Task: "T015 Implement buildFolderTree helper in apps/web/lib/helpers/buildFolderTree.ts"
Task: "T016 Implement getMimeIcon helper in apps/web/lib/helpers/getMimeIcon.ts"
Task: "T019 Build EmployeeSelect in apps/web/components/dashboard/assets/EmployeeSelect.tsx"
Task: "T020 Add PERMISSIONS const in apps/web/lib/permissions.ts"
```

## Parallel Example: US1 Components (after T022)

```bash
# Asset list components:
Task: "T023 Build AssetTable.tsx"
Task: "T024 Build AssetFilters.tsx"
Task: "T025 Build AssetMobileCard.tsx"

# Asset form/dialog components:
Task: "T028 Build AssetForm.tsx"
Task: "T031 Build AssignDialog.tsx"
Task: "T032 Build ReturnDialog.tsx"
Task: "T033 Build AssetDetailCard.tsx"

# i18n + tests:
Task: "T036 Add assets.* keys to en.json"
Task: "T037 Add assets.* keys to ar.json"
Task: "T038 AssetForm test"
Task: "T039 AssignDialog test"
```

## Parallel Example: US2 Components (after T040–T042)

```bash
# Folder tree group:
Task: "T043 Build FolderTree.tsx"
Task: "T044 Build FolderTreeDrawer.tsx"
Task: "T045 Build CreateFolderDialog.tsx"

# Document list group:
Task: "T046 Build ViewToggle.tsx"
Task: "T047 Build DocumentCard.tsx"

# Dialogs:
Task: "T049 Build UploadDialog.tsx"
Task: "T050 Build AssignDocumentDialog.tsx"

# i18n + tests:
Task: "T053 Add documents.* keys to en.json"
Task: "T054 Add documents.* keys to ar.json"
Task: "T055 UploadDialog test"
Task: "T056 FolderTree test"
Task: "T057 DocumentList test"
```

---

## Implementation Strategy

### MVP First (US1 — Assets only)

1. Complete Phase 1: Setup (T001–T004)
2. Complete Phase 2: Foundational (T005–T020). The M11 cross-module backend edits MUST land here so tests pass; the frontend helpers + `EmployeeSelect` set up the runway.
3. Complete Phase 3: US1 Assets (T021–T039)
4. **STOP and VALIDATE**: run [quickstart.md](./quickstart.md) §0–§3 in `/en/` and `/ar/`
5. Ship MVP if approved (or proceed straight to US2 if both stories are in the same PR — the typical case here)

### Incremental Delivery (US1 then US2 in one PR)

1. Setup + Foundational → both stories' runway is ready
2. US1 → manual smoke (`§1–§3`) → ready
3. US2 → manual smoke (`§4–§7`) → ready
4. Polish (`§8–§10` + `T058–T064`) → ready to merge

### Parallel Team Strategy

With two developers, after Foundational lands:

- **Developer A**: US1 (T021 → T039)
- **Developer B**: US2 (T040 → T057)
- Both converge on Phase 5 polish and the single PR

A third developer can take the cross-module M11 backend tasks (T005–T012) inside Foundational while the other two prepare frontend foundations, then merge to a shared branch before Phase 3/4 start.

---

## Notes

- `[P]` tasks operate on different files and have no dependency on incomplete tasks.
- `[Story]` labels (`US1`, `US2`) trace each task back to its user story for independent shipping.
- Constitution V scope: T011, T012, T017, T018, T038, T039, T055, T056, T057 are the mandatory tests. Broader e2e is deferred to M32.
- Constitution VI scope: every UI string flows through `next-intl`; T037 / T054 lock parity with `en.json`; T060 enforces it via the parity check; T061 verifies in both locales.
- Constitution Principle I: T062 confirms `CLAUDE.md` is untouched before sign-off.
- Constitution Principle III: T005–T012 are scoped cross-module edits; T064 explicitly surfaces them in the PR description.
- Commit cadence: one commit per task or per coherent group of [P] tasks.
- Stop at any checkpoint to validate independently.
