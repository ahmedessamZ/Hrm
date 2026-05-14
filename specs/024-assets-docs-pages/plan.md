# Implementation Plan: M24 — Asset & Document Pages

**Branch**: `feature/024-Asset-And-Doc-Pages` | **Date**: 2026-05-05 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/024-assets-docs-pages/spec.md`

## Summary

Build the HR Dashboard Asset and Document management UI. **Assets** ship as a paginated list with filters (category / status / condition), search, sort, plus dedicated routes for create / detail / edit, an assignee selector dialog, and a return-from-employee dialog. **Documents** ship as a single page combining an eagerly-fetched recursive folder tree (with a pinned Trash pseudo-folder) and a grid/list document view with multi-file drag-drop upload and metadata-edit dialogs. The module is **frontend only** — the canonical M10 Asset and M11 Document APIs are complete and consumed as-is, with two small additive query-param extensions to M11's folder/document list endpoints recorded as cross-module edits (see "Files to Modify" and the spec's Session 2026-05-05 plan-time follow-ups). M024 reuses M19's dashboard shell, the existing shadcn/ui primitives, the `apiFetch` client, and the `useAuthStore` permission set; net new is `apps/web/app/[locale]/(dashboard)/{assets,documents}/**`, `apps/web/components/dashboard/{assets,documents}/**`, and the supporting API/hook layer.

The user attached the `HRM Platform Design System-handoff.zip` design bundle as input. Per the ratified Q1 clarification, M024 does **not** adopt the V2 design-system patterns (`hero-band`, `toolbar-v2`, `chip-row`, `stat-tile-v2`); the bundle stays reference-only and the visual treatment matches the existing shadcn/ui conventions used by Employees / Attendance / Requests. A platform-wide V2 migration is a separate effort.

## Technical Context

**Language/Version**: TypeScript 5 strict on Node.js 20 LTS
**Primary Dependencies**:
- Next.js 15 App Router (React 19) + shadcn/ui + Tailwind CSS 4
- TanStack Query v5 (server state) + TanStack Table v8 (existing `DataTable`)
- React Hook Form + Zod (form validation; schemas re-exported from `@hrm/dto`)
- next-intl (i18n; `en` + `ar` lockstep)
- Zustand (`useAuthStore`, `useUIStore`)
- lucide-react (icons; `Package`, `FolderOpen`, `Trash2`, `Upload`, `Download`, etc.)
- sonner (toast — accessed only via `useUIStore.pushToast`)

**Storage**: N/A — frontend module. All persistence is via M10 and M11 REST endpoints.
**Testing**: Vitest + React Testing Library for hooks and pure helpers (`buildFolderTree`, status/condition badge mapping, file-type validation, mime → icon mapping). No e2e scope per Constitution V (deferred to M32).
**Target Platform**: Modern evergreen browsers (Chrome 120+, Safari 17+, Firefox 120+). Per ratified Q2: full mobile parity at 375 px including a folder-tree drawer, table → card lists, sticky bottom action bar, and file-picker fallback for the upload drag-drop zone.
**Project Type**: Web — frontend route module within the existing Turborepo `apps/web/` workspace.
**Performance Goals**: Asset table TTFP < 200 ms after data; folder tree single-call render < 250 ms for hierarchies up to ~500 folders; document list TTFP equivalent to the asset table; upload progress polled per file at 10 Hz minimum; mutation round-trip toast < 1 s on local network.
**Constraints**: NON-NEGOTIABLE bilingual (en + ar) at parity per Constitution VI; logical CSS only (`ms-` / `me-` / `ps-` / `pe-`); no `tenant_id`; `apiFetch` is the only HTTP entry point for JSON requests; document download is the documented exception per ratified Q5 (browser-native anchor).
**Scale/Scope**: 5 routes + 1 documents route, 14 React components (4 page clients + 10 reusable), 2 API client modules, 2 hook modules, 1 pure helper (`buildFolderTree`), ≈110 new translation keys per locale (≈220 total).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Status | Notes |
|---|---|---|---|
| I | CLAUDE.md Integrity | ✅ Pass | M24 is a feature PR; CLAUDE.md is **not** edited. The plan workflow's `update-agent-context.sh` step is skipped per the constitution's deferred TODO at the top of `.specify/memory/constitution.md`. The PR description will assert "CLAUDE.md unchanged" and the pre-PR checklist (`git diff origin/main -- CLAUDE.md` returns empty) will run. |
| II | Spec-Driven Development | ✅ Pass | spec.md → clarify (5 Q/A, Session 2026-05-05) → plan-time follow-ups (2 Q/A added in same Session 2026-05-05 plan-time block) → plan.md → tasks.md (next) → analyze → implement. The two Phase 0 deviations from the ratified Q3/Q4 (M11 endpoint shape) are recorded in `spec.md` as explicit follow-up Q/As, not silently absorbed into this plan. |
| III | Module Scope Discipline | ✅ Pass with explicit cross-module edits | M24 owns `apps/web/app/[locale]/(dashboard)/{assets,documents}/**`, `apps/web/components/dashboard/{assets,documents}/**`, `apps/web/lib/api/dashboard/{assets,documents,folders}.ts`, `apps/web/lib/hooks/dashboard/{useAssets,useDocuments}.ts`, plus `apps/web/messages/{en,ar}.json` keys under `assets.*` and `documents.*` namespaces. **Two small cross-module edits to M11** (additive, default-off, backward-compatible) are scoped here and listed under "Files to Modify": `include_descendants` flag on `FolderQuerySchema` and `deleted_only` flag on `DocumentQuerySchema`. Both are direct consequences of M024's contract (eager folder tree, Trash pseudo-folder pagination) and are documented in `spec.md`'s Session 2026-05-05 plan-time follow-ups. **No Prisma migrations**. |
| IV | Architectural Conventions Are Normative | ✅ Pass | RSC by default; client boundaries only where state/effects are required (the document-list client wrapper, dialogs, the upload progress UI, the mobile folder-tree drawer). Logical CSS only. Existing shadcn primitives only — no new shadcn primitives installed in M24. `apiFetch` for every JSON request. **API client style alignment:** spec.md illustrated the API client as object exports (`assetsApi.list(...)`); the codebase convention is named function exports (`listEmployees(...)`). M024 follows the codebase convention; this is a pure code-style alignment, not a behavior change. |
| V | Service-Layer Test Coverage | ✅ Pass (frontend-adapted) + 1 backend service touch | Frontend module has no Nest services beyond the two cross-module M11 edits. The M11 `FolderService.list` and `DocumentService.list` changes each ship with a new Jest unit test branch covering `include_descendants=true` and `deleted_only=true` (and the 422 mutual-exclusion case for `deleted_only` + `include_deleted`). Frontend unit tests cover: `buildFolderTree(folders)` (root, single-level, deep nesting, orphan detection), `getMimeIcon(mime)`, the file-type-allowed validator, the document-list `mode` switching, and the 422 → field-level error mapping in the asset and document forms. |
| VI | Bilingual Platform — en + ar (NON-NEGOTIABLE) | ✅ Pass | Every visible string flows through `next-intl`. New keys land in `apps/web/messages/{en,ar}.json` with identical key sets — CI parity check enforces. RTL verified at 375 px and 1280 px in Arabic. The folder tree drawer's right-anchored slide-in flips correctly via logical CSS. The `Accept-Language` header on every `apiFetch` call ensures M10/M11 translated 409 / 404 / 422 messages flow back in the user's language. The explicit Arabic-rendering AC added during clarify is satisfied by manual smoke and the i18n key-parity check. |

**Result:** No constitution violations. The two M11 cross-module edits are explicitly justified under Principle III's exception clause and recorded as spec follow-ups under Principle II. Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/024-assets-docs-pages/
├── plan.md                # This file (/speckit-plan output)
├── research.md            # Phase 0 — endpoint reconciliation, design-system mapping, two M11 gaps
├── data-model.md          # Phase 1 — frontend type aliases (re-exports + locals)
├── contracts/
│   ├── assets.api.ts          # TypeScript signatures for asset client + hooks + query keys
│   ├── documents.api.ts       # TypeScript signatures for folder + document clients + hooks
│   └── permissions.ts         # Permission key constants used in M24 UI
├── quickstart.md          # Phase 1 — manual smoke-test script
└── tasks.md               # /speckit-tasks output (NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
apps/web/
├── app/
│   └── [locale]/
│       └── (dashboard)/
│           ├── assets/                          # NEW (M24 owns)
│           │   ├── page.tsx                     # Server component — initial list + filters from searchParams
│           │   ├── assets-page-client.tsx       # Client wrapper — table state, dialogs
│           │   ├── new/page.tsx                 # Server component — wraps AssetForm
│           │   └── [id]/
│           │       ├── page.tsx                 # Server component — detail view
│           │       ├── asset-detail-client.tsx  # Client — dialogs (Assign / Return / Delete)
│           │       └── edit/page.tsx            # Server component — fetches + wraps AssetForm
│           └── documents/                       # NEW (M24 owns)
│               ├── page.tsx                     # Server component — initial folder tree + first-folder doc list
│               └── documents-page-client.tsx    # Client wrapper — tree state, mode switching, dialogs
├── components/
│   ├── ui/                                      # untouched (shadcn primitives)
│   ├── shared/                                  # untouched (DataTable, StatusBadge, ConfirmDialog, …)
│   └── dashboard/
│       ├── assets/                              # NEW (M24 owns)
│       │   ├── AssetTable.tsx
│       │   ├── AssetFilters.tsx
│       │   ├── AssetForm.tsx
│       │   ├── AssetDetailCard.tsx
│       │   ├── AssetMobileCard.tsx              # Mobile card layout for the asset table → cards swap
│       │   ├── AssignDialog.tsx
│       │   ├── ReturnDialog.tsx
│       │   └── EmployeeSelect.tsx               # Searchable employee combobox (shared with documents)
│       └── documents/                           # NEW (M24 owns)
│           ├── FolderTree.tsx                   # Recursive renderer + pinned Trash node
│           ├── FolderTreeDrawer.tsx             # Mobile drawer wrapping FolderTree
│           ├── DocumentList.tsx                 # Grid + list view; mode="active" | "trash"
│           ├── DocumentCard.tsx                 # Grid-view card (also used at <768 px)
│           ├── ViewToggle.tsx
│           ├── UploadDialog.tsx                 # Drag-drop + multi-file + per-file progress
│           ├── CreateFolderDialog.tsx
│           └── AssignDocumentDialog.tsx
├── lib/
│   ├── api/
│   │   ├── client.ts                            # untouched
│   │   └── dashboard/                           # M24 adds three files
│   │       ├── assets.ts                        # NEW
│   │       ├── documents.ts                     # NEW
│   │       └── folders.ts                       # NEW
│   ├── hooks/
│   │   └── dashboard/
│   │       ├── useAssets.ts                     # NEW (M24)
│   │       └── useDocuments.ts                  # NEW (M24) — exports useFolderTree, useDocuments, etc.
│   └── helpers/
│       ├── buildFolderTree.ts                   # NEW (M24) — pure helper
│       └── getMimeIcon.ts                       # NEW (M24) — mime → lucide-react Icon component
└── messages/
    ├── en.json                                  # MODIFY — add assets.* and documents.* namespaces
    └── ar.json                                  # MODIFY — mirror keys

apps/api/src/document/
├── folder.service.ts                            # MODIFY — honor include_descendants flag (cross-module, M11 owner)
├── document.service.ts                          # MODIFY — honor deleted_only flag (cross-module, M11 owner)
└── tests/
    ├── folder.service.spec.ts                   # MODIFY — add include_descendants branch test
    └── document.service.spec.ts                 # MODIFY — add deleted_only branch + mutual-exclusion test

packages/dto/src/document/
├── folder-query.schema.ts                       # MODIFY — add optional include_descendants
└── document-query.schema.ts                     # MODIFY — add optional deleted_only + refine for mutual exclusion
```

**Structure Decision**: Web-app feature module (Option 2 from the template). Owns `(dashboard)/assets/**` and `(dashboard)/documents/**` route segments and the matching `components/dashboard/{assets,documents}/` folders. No new shadcn primitives are installed; everything composes from existing `components/ui/` and `components/shared/`. Two additive backend changes to M11 (and matching DTO updates) are scoped here under Principle III's exception clause and recorded in the spec.

## Phase 0 — Outline & Research

Outputs: [research.md](./research.md). Highlights:

1. **API endpoint reconciliation against shipped M10 / M11 services.** Two material gaps discovered:
   - **M11 `GET /admin/folders` does not return the full tree** when `parent_id` is omitted — it returns only root-level folders (the service applies `parentId: query.parent_id ?? null`). Resolution recorded as a spec follow-up (Session 2026-05-05 plan-time follow-ups Q1): extend `FolderQuerySchema` with `include_descendants?: boolean`. Frontend falls back to recursive on-mount fetch until the extension lands; the post-extension call is `GET /admin/folders?include_descendants=true`.
   - **M11 `DocumentQuerySchema.include_deleted` returns active + deleted, not deleted-only.** Resolution recorded as spec follow-up Q2: add `deleted_only?: boolean`. Mutually exclusive with `include_deleted` (422 when both set).
2. **Asset assignee field name.** Spec.md illustrated the response with `assignee` but the published `@hrm/types` `AdminAssetResource` exposes `assigned_to: AssigneeSummary | null`. The shipped type wins; spec example is illustrative only.
3. **Existing shared components inventory.** A domain-agnostic `EmployeeSelect`-style combobox does not yet exist in `components/shared/`. M21 ships an `EmployeeFilterCombobox` in `components/dashboard/attendance/`. M24 introduces a similar `EmployeeSelect` under `components/dashboard/assets/EmployeeSelect.tsx` and reuses it from documents — extracting to `components/shared/` is deferred until a third caller appears (rule of three).
4. **Multi-file upload with progress.** `fetch` cannot report upload progress; M24 uses `XMLHttpRequest` inside a small `uploadWithProgress(url, formData, onProgress)` helper colocated in `lib/api/dashboard/documents.ts`. Honors the auth cookie automatically (same-origin); falls back to `apiFetch` (no progress) on transport errors.
5. **Folder-tree drawer pattern at < 768 px.** Use shadcn `Sheet` (`side="start"`) wrapping the same `FolderTree` component. The trigger is a button in the document list toolbar showing the selected folder name; selecting a folder closes the sheet automatically.
6. **Anchor-based document download.** Confirmed the M11 `GET /admin/documents/:id/download` endpoint serves `Content-Disposition: attachment` (covered by the existing M11 service test). M024 wraps the icon button in `<a href={getDownloadUrl(id)} download rel="noopener" />` per ratified Q5; no JS Blob is allocated.
7. **Permission keys.** `assets.view`, `assets.create`, `assets.update`, `assets.delete`, `assets.assign` exist in `apps/api/src/rbac/constants/permissions.ts` (verified at plan time). For documents: `documents.view`, `documents.create`, `documents.update`, `documents.delete`, `documents.assign`. The frontend mirrors them as a typed `PERMISSIONS` const in `contracts/permissions.ts` (no API-side import; the frontend never imports from `apps/api/src/`).

## Phase 1 — Design & Contracts

### Data model (frontend types)

See [data-model.md](./data-model.md). All shapes mirror M10/M11 response envelopes; types come from `@hrm/types` (`AdminAssetResource`, `FolderResource`, `DocumentResource`, `AssigneeSummary`, etc.) with M024-local interfaces only for purely client-side concerns:

- `FolderNode` — tree-built shape: `{ id, name, parent_id, color, children: FolderNode[], childrenCount, documentsCount }`. Used by `FolderTree` and `buildFolderTree`.
- `AssetFilterState`, `DocumentFilterState` — URL-syncable filter state.
- `DocumentListMode = 'active' | 'trash'` — drives `DocumentList` action visibility.
- `UploadProgress` — `{ fileName, total, transferred, status: 'queued' | 'uploading' | 'success' | 'failed', error?: string }`.
- TanStack Query key factories per domain.

### Interface contracts

See `contracts/`. Each file declares the TypeScript signatures of the API client functions and TanStack Query hooks the components consume — agreed in advance so component authors and hook authors can work in parallel.

| File | Owns |
|---|---|
| `contracts/assets.api.ts` | `listAssets`, `getAsset`, `createAsset`, `updateAsset`, `deleteAsset`, `assignAsset`, `returnAsset`, `listEmployeeOptions` + matching `useAssets`, `useAsset`, `useCreateAsset`, `useUpdateAsset`, `useDeleteAsset`, `useAssignAsset`, `useReturnAsset`, `useEmployeeOptions` hook signatures and the `assetsKeys` query-key factory. |
| `contracts/documents.api.ts` | `listFolders`, `getFolder`, `createFolder`, `updateFolder`, `deleteFolder`, `listDocuments`, `getDocument`, `createDocument` (multipart), `updateDocument`, `deleteDocument` (soft), `restoreDocument`, `getDownloadUrl`, plus `useFolderTree`, `useFolders`, `useDocuments`, `useDocument`, the four mutation hooks per entity, and the `foldersKeys` / `documentsKeys` query-key factories. Includes the `uploadWithProgress` XHR helper. |
| `contracts/permissions.ts` | `PERMISSIONS` const map: `ASSETS_VIEW`, `ASSETS_CREATE`, `ASSETS_UPDATE`, `ASSETS_DELETE`, `ASSETS_ASSIGN`, `DOCUMENTS_VIEW`, `DOCUMENTS_CREATE`, `DOCUMENTS_UPDATE`, `DOCUMENTS_DELETE`, `DOCUMENTS_ASSIGN`. |

### Quickstart

See [quickstart.md](./quickstart.md). Manual smoke-test checklist after `pnpm dev` in both `/en/` and `/ar/` locales:
- Asset list → filter → sort → create → edit → delete → assign → return.
- Document list → folder navigation → create folder → upload (drag-drop and click-to-pick) → grid/list toggle → assign → soft-delete → Trash → restore.
- Mobile viewport (375 px) — folder-tree drawer, table-to-cards swap, sticky bottom action bar, file-picker fallback.
- RTL sweep — folder tree right-anchored, sticky bottom action bar end-aligned, no clipped controls.

### Agent context update

**Skipped** per Constitution Principle I. The script `.specify/scripts/bash/update-agent-context.sh` writes to `CLAUDE.md`; the constitution forbids feature PRs from mutating `CLAUDE.md`. The plan-template step is documented as a deferred TODO at the top of `.specify/memory/constitution.md`. The plan-time discoveries that *would* warrant agent-context updates (the M11 query-param extensions, the `EmployeeSelect` placement decision, the `XMLHttpRequest`-based upload helper) are captured in `spec.md`'s Clarifications section and in `contracts/` instead.

## Existing Code to Reuse

| Artifact | Path | Provides | Used By |
|---|---|---|---|
| `apiFetch`, `API_BASE`, `ApiError` | `apps/web/lib/api/client.ts` | HTTP wrapper with auto-refresh, `Accept-Language`, error normalization; `API_BASE` used by anchor-based document download | All hooks; `getDownloadUrl(id)` for download anchors |
| `DashboardShellClient` + Sidebar/TopNav | `apps/web/components/dashboard/layout/*` | Auth-hydrated shell, nav, breadcrumbs | M24 routes inherit shell from `(dashboard)/layout.tsx`; the `assets` and `documents` nav links already exist in `nav-links.ts` (verified at plan time) |
| `DataTable` | `apps/web/components/shared/DataTable.tsx` | TanStack Table wrapper (sorting, server-side pagination, loading skeleton, empty state) | `AssetTable`, `DocumentList` (list view) |
| `StatusBadge` | `apps/web/components/shared/StatusBadge.tsx` | Status pill with color map | Asset Status column (`available` / `assigned` / `under_repair` / `retired`) and Condition column (`excellent` / `good` / `fair` / `poor`) |
| `ConfirmDialog` | `apps/web/components/shared/ConfirmDialog.tsx` | Imperative confirm modal | Asset delete, folder delete, document delete (soft), document restore |
| `EmptyState`, `LoadingSpinner`, `Pagination`, `SearchInput` | `apps/web/components/shared/*` | Standard table affordances | `AssetTable`, `DocumentList`, `FolderTree` (loading skeleton) |
| `useAuthStore` | `apps/web/stores/auth.ts` | Hydrated current admin profile (incl. `permissions: string[]`) | `usePermission` reads from here for action gating |
| `useUIStore.pushToast` | `apps/web/stores/ui.ts` | Toast queue → sonner | Every mutation hook |
| `cn` | `apps/web/lib/utils.ts` | clsx + tailwind-merge | Every component |
| `formatDate`, `formatDateTime` | `apps/web/lib/date.ts` | Locale-aware date formatting | Asset purchase_date / warranty_expires_at columns; document created_at; trash deleted_at |
| `formatNumber`, `formatCurrency` | `apps/web/lib/format.ts` | Locale-aware number / currency formatting | Asset purchase_cost (currency from M14 Settings — defaults to EGP); file size human-readable |
| `usePermission` | `apps/web/lib/hooks/usePermission.ts` | `can(key)` from `useAuthStore.permissions` | Action-gating in `AssetTable` row actions, `AssetDetailCard` buttons, document context menus |
| shadcn primitives | `apps/web/components/ui/*` | Card, Button, Dialog, AlertDialog, Sheet (drawer), DropdownMenu, Table, Tabs, Avatar, Badge, Input, Label, Textarea, Select, Combobox, Calendar, Popover, Skeleton, Tooltip | Composed throughout M24 — no new primitives required |
| `Link`, `useRouter`, `usePathname` from `@/i18n/navigation` | `apps/web/i18n/navigation.ts` | Locale-aware routing | Asset list ↔ detail ↔ edit transitions; documents page back-link |
| `@hrm/types` shapes | `packages/types/src/{asset,document,api-response,pagination}.ts` | `AdminAssetResource`, `AssetStatus`, `AssetCondition`, `AssigneeSummary`, `FolderResource`, `FolderChildSummary`, `FolderSummary`, `DocumentResource`, `FileSummary`, `CreatorSummary`, `DocumentListResponse`, `ApiResponse`, `PaginatedResponse`, `PaginationMeta` | Hooks, contracts, components |
| `@hrm/dto` schemas | `packages/dto/src/{asset,document}/*` | `CreateAssetSchema`, `UpdateAssetSchema`, `AssignAssetSchema`, `AssetQuerySchema`, `CreateFolderSchema`, `UpdateFolderSchema`, `FolderQuerySchema`, `CreateDocumentSchema`, `UpdateDocumentSchema`, `DocumentQuerySchema`, `ALLOWED_FILE_EXTENSIONS` | React Hook Form `zodResolver` for `AssetForm`, `CreateFolderDialog`, `UploadDialog`; client-side mime/extension validation in `UploadDialog` |
| Existing M21 `EmployeeFilterCombobox` pattern | `apps/web/components/dashboard/attendance/EmployeeFilterCombobox.tsx` | Reference for the M24 `EmployeeSelect` (popover + Command typeahead over `/admin/employees?per_page=200`) | M24's `EmployeeSelect` follows the same pattern; deferring extraction to `components/shared/` until a third caller justifies it |

## Existing Code to Extend

| Artifact | Path | Modification | Why |
|---|---|---|---|
| `apps/web/messages/en.json` | new keys under `assets.*` (≈55 keys) and `documents.*` (≈55 keys including `documents.trash.*`) | Module-local i18n, parity-locked with `ar.json` | Constitution VI |
| `apps/web/messages/ar.json` | mirror of `en.json` keys with Arabic translations | Same as above | Constitution VI |

The `nav-links.ts` `assets` and `documents` links already exist from M19 — no edit needed.

## Cross-Module Edits (M11 — Document API)

These are explicit Principle-III-exception edits, scoped here as direct consequences of M024's contract per Sessions 2026-05-05 plan-time follow-ups. Each is additive, default-off, and preserves all existing M11 behavior.

| File | Change | Purpose |
|---|---|---|
| `packages/dto/src/document/folder-query.schema.ts` | Add `include_descendants: z.coerce.boolean().optional().default(false)` | Enables eager full-tree fetch (Q4) |
| `apps/api/src/document/folder.service.ts` | In `list()`, change `where` to `{ deletedAt: null, ...(query.include_descendants ? {} : { parentId: query.parent_id ?? null }) }` | Honors the new flag |
| `apps/api/src/document/tests/folder.service.spec.ts` | Add a unit test branch: `include_descendants=true returns all folders regardless of parent_id` | Constitution V — every new branching path needs a unit test |
| `packages/dto/src/document/document-query.schema.ts` | Add `deleted_only: z.coerce.boolean().optional().default(false)`; add a `.refine(...)` so passing both `deleted_only=true` AND `include_deleted=true` is invalid (translates to 422) | Enables Trash pagination (Q3) without leaking active docs |
| `apps/api/src/document/document.service.ts` | In `buildAdminWhere()` (or equivalent), if `query.deleted_only` is true: replace the default `deletedAt: null` filter with `deletedAt: { not: null }` | Honors the new flag |
| `apps/api/src/document/tests/document.service.spec.ts` | Add two unit test branches: (a) `deleted_only=true returns only soft-deleted documents`, (b) `passing both deleted_only and include_deleted throws 422` | Constitution V |
| `apps/api/src/i18n/{en,ar}/validation.json` | Add a new key for the mutual-exclusion 422 message | Principle VI |

These changes ship inside the M024 PR. The PR description must call them out explicitly per Principle III, and the M11 status row in `docs/STATUS.md` adds a brief note crediting the additive extension.

## File Inventory

### Files to Create

**App routes (8):**
- `apps/web/app/[locale]/(dashboard)/assets/page.tsx` — Server component; reads `searchParams`, calls `apiFetch` server-side for the initial list, renders `AssetsPageClient`.
- `apps/web/app/[locale]/(dashboard)/assets/assets-page-client.tsx` — Client component; owns table state (TanStack Query hooks), filter state.
- `apps/web/app/[locale]/(dashboard)/assets/new/page.tsx` — Server component; renders `AssetForm` with no `defaultValues`.
- `apps/web/app/[locale]/(dashboard)/assets/[id]/page.tsx` — Server component; fetches the asset and renders `AssetDetailCard` + `AssetDetailClient`.
- `apps/web/app/[locale]/(dashboard)/assets/[id]/asset-detail-client.tsx` — Client wrapper; owns Assign / Return / Delete dialog state.
- `apps/web/app/[locale]/(dashboard)/assets/[id]/edit/page.tsx` — Server component; fetches the asset and renders `AssetForm` with `defaultValues`.
- `apps/web/app/[locale]/(dashboard)/documents/page.tsx` — Server component; eagerly fetches the folder tree (single call once M11 extension lands; recursive fallback otherwise) and the active-folder document list, renders `DocumentsPageClient`.
- `apps/web/app/[locale]/(dashboard)/documents/documents-page-client.tsx` — Client wrapper; owns selected-folder state, mode switching, dialog open/close.

**Components — assets (8):**
- `AssetTable.tsx` — Wraps `DataTable`; columns Name, Serial Number, Category, Status, Condition, Assignee, Purchase Date, Actions. Row click → `/assets/[id]`.
- `AssetMobileCard.tsx` — Card layout for the < 768 px swap; same data, vertical stack.
- `AssetFilters.tsx` — Category text-input or select (M10 stores category as a free-text string), Status select, Condition select; URL search-param sync.
- `AssetForm.tsx` — React Hook Form + Zod (`CreateAssetSchema | UpdateAssetSchema`); fields per spec; `defaultValues?: AdminAssetResource` switches to edit mode.
- `AssetDetailCard.tsx` — Header (name, asset_id, status & condition badges); details grid; assignment section.
- `AssignDialog.tsx` — `Dialog` with `EmployeeSelect`; calls `useAssignAsset`.
- `ReturnDialog.tsx` — `AlertDialog` (confirmation phrasing with assignee name); calls `useReturnAsset`.
- `EmployeeSelect.tsx` — Popover + Command typeahead over `/admin/employees?per_page=200`. Returns `{ id, name, employee_id }`.

**Components — documents (8):**
- `FolderTree.tsx` — Recursive renderer; consumes `useFolderTree()` (single call) and renders `FolderNode[]` plus the pinned Trash node at the bottom (separator + trash icon). Selected node highlighted; context menu Rename/Delete (disabled in trash mode and on the Trash node itself).
- `FolderTreeDrawer.tsx` — Mobile wrapper: `Sheet side="start"` containing `FolderTree`. Trigger button shows the current folder name with a chevron icon.
- `DocumentList.tsx` — Grid + list view; `mode="active" | "trash"` switches actions; uses `DocumentCard` (grid) or `DataTable` (list).
- `DocumentCard.tsx` — Grid-view card: file-type icon (`getMimeIcon`), title, description, assignee, file size, created date, actions menu.
- `ViewToggle.tsx` — Two-button toggle (Grid / List); persists preference to `localStorage` keyed by `'documents.viewMode'`.
- `UploadDialog.tsx` — Drag-drop zone (HTML5 drag events; no new dep) + click-to-pick `<input type="file" multiple>`; per-file `UploadProgress` rows; final per-file metadata fields (title, description, folder, assigned_to). Uses `uploadWithProgress` (XHR) for progress.
- `CreateFolderDialog.tsx` — `Dialog` with name input + parent folder select (uses `useFolders()` flat list).
- `AssignDocumentDialog.tsx` — `Dialog` with `EmployeeSelect`; calls `useUpdateDocument` with `assigned_to`.

**API client modules (3):**
- `apps/web/lib/api/dashboard/assets.ts` — `listAssets`, `getAsset`, `createAsset`, `updateAsset`, `deleteAsset`, `assignAsset(id, employee_id)`, `returnAsset(id)`. All call `apiFetch`.
- `apps/web/lib/api/dashboard/folders.ts` — `listFolders(query?)`, `getFolder(id)`, `createFolder`, `updateFolder`, `deleteFolder`. `listFolders` accepts the new `include_descendants` flag.
- `apps/web/lib/api/dashboard/documents.ts` — `listDocuments(query?)`, `getDocument`, `updateDocument`, `softDeleteDocument`, `restoreDocument`, `getDownloadUrl(id)` (returns string), `uploadDocument(formData, onProgress)` (uses `uploadWithProgress` helper, also exported here).

**Hooks (2):**
- `apps/web/lib/hooks/dashboard/useAssets.ts` — `useAssets`, `useAsset`, `useCreateAsset`, `useUpdateAsset`, `useDeleteAsset`, `useAssignAsset`, `useReturnAsset`, `useEmployeeOptions`. Each mutation invalidates `assetsKeys.all` and (for detail-affecting mutations) `assetsKeys.detail(id)`.
- `apps/web/lib/hooks/dashboard/useDocuments.ts` — `useFolderTree`, `useFolders` (flat), `useFolder`, `useCreateFolder`, `useUpdateFolder`, `useDeleteFolder`, `useDocuments`, `useDocument`, `useUploadDocument`, `useUpdateDocument`, `useSoftDeleteDocument`, `useRestoreDocument`. Folder mutations invalidate the single `['folders', 'tree']` and `['folders', 'list']` keys; document mutations invalidate `documentsKeys.list(filters)` and the affected detail.

**Pure helpers (2):**
- `apps/web/lib/helpers/buildFolderTree.ts` — `buildFolderTree(folders: FolderResource[]): FolderNode[]` — pure tree assembly from the flat list. Detects orphans (parent_id pointing to a non-existent folder) and surfaces them under root with a `_orphan: true` flag for UI treatment.
- `apps/web/lib/helpers/getMimeIcon.ts` — `getMimeIcon(mime: string): LucideIcon` — maps mime types to lucide icons (PDF → `FileText`, DOC → `FileText`, XLS → `FileSpreadsheet`, image → `FileImage`, ZIP → `FileArchive`, default → `File`).

**Translation keys (2 files modified, ≈110 new keys per locale):**
- `apps/web/messages/en.json` — `assets.*` (filters, status, condition, columns, form, dialogs) and `documents.*` (folder, upload, list, trash, dialogs, errors).
- `apps/web/messages/ar.json` — Arabic translations of the exact same key set.

**Tests (per Constitution V — frontend-adapted):**
- `apps/web/lib/helpers/__tests__/buildFolderTree.test.ts` — root-only, single-level, deep nesting, orphan surfacing, empty input.
- `apps/web/lib/helpers/__tests__/getMimeIcon.test.ts` — every supported extension + default fallback.
- `apps/web/components/dashboard/assets/__tests__/AssetForm.test.tsx` — required-field validation, edit-mode default population, 422 → `setError` mapping.
- `apps/web/components/dashboard/assets/__tests__/AssignDialog.test.tsx` — selection + submit + invalidation hook fired.
- `apps/web/components/dashboard/documents/__tests__/UploadDialog.test.tsx` — file-size cap (20 MB), file-type whitelist, multi-file progress UI updates, drop event fallback to file-picker.
- `apps/web/components/dashboard/documents/__tests__/FolderTree.test.tsx` — Trash node always pinned at bottom; in trash mode, "New Folder" disabled and folder context menus hidden.
- `apps/web/components/dashboard/documents/__tests__/DocumentList.test.tsx` — `mode="active"` vs `mode="trash"` action visibility differs as specified; download anchor renders with the correct `href`.
- **Cross-module backend tests** (M11):
  - `apps/api/src/document/tests/folder.service.spec.ts` — `include_descendants=true` returns all folders.
  - `apps/api/src/document/tests/document.service.spec.ts` — `deleted_only=true` returns only soft-deleted; `deleted_only=true` + `include_deleted=true` throws 422.

### Files to Modify

**Frontend (i18n only):**
- `apps/web/messages/en.json` — add `assets.*` and `documents.*` namespaces.
- `apps/web/messages/ar.json` — add the parallel keys.

**Cross-module backend (M11) — Principle III exception, justified above:**
- `packages/dto/src/document/folder-query.schema.ts` — add `include_descendants` flag.
- `packages/dto/src/document/document-query.schema.ts` — add `deleted_only` flag + mutual-exclusion refine.
- `apps/api/src/document/folder.service.ts` — honor `include_descendants` in `list()`.
- `apps/api/src/document/document.service.ts` — honor `deleted_only` in `buildAdminWhere()` (or equivalent).
- `apps/api/src/document/tests/folder.service.spec.ts` — branch test.
- `apps/api/src/document/tests/document.service.spec.ts` — two new branch tests.
- `apps/api/src/i18n/en/validation.json` — add the mutual-exclusion message key.
- `apps/api/src/i18n/ar/validation.json` — add the parallel key.

**Documentation:**
- `docs/STATUS.md` — when M024 ships, update its row to `complete` and add a one-line note to the M11 row crediting the additive extension.

### Files to Delete

(none)

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| (none) | n/a | n/a |

The two M11 cross-module edits are not Principle-III violations — they fall under Principle III's documented exception ("Cross-module edits are permitted only when explicitly scoped in the feature's `plan.md` under 'Files to Modify' AND the edit is a direct consequence of the feature's contract"). They are listed above and called out in the spec's Session 2026-05-05 plan-time follow-ups; reviewer approval of the M024 PR includes approval of both edits.

## Open Questions / Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | M14 Settings module owns the deployment currency for `purchase_cost` formatting; M24 currently passes the value through `formatCurrency(..., 'EGP')` as a default. | Read currency from M14's `useSettings()` once it lands. Until then the EGP default matches the existing M21 behavior. Track as a follow-up if a non-EGP deployment surfaces. |
| R2 | The asset `category` field is a free-text string in M10 (no separate `categories` table). The filter dropdown lists categories observed in the current page only — early deployments with few assets will show a sparse menu. | Acceptable for v1. If churn is high, post-M24 follow-up: add a small `GET /admin/assets/categories` aggregation endpoint to M10 and switch the filter to a server-driven list. |
| R3 | The recursive folder-tree fallback (used until the M11 `include_descendants` extension lands) issues N requests for an N-folder hierarchy. For deep trees this can briefly stall the documents page. | Mitigated by the cache: each call seeds `['folders', parentId]` so subsequent expansions are instant. The fallback path is short-lived — the cross-module M11 extension lands in the same M024 PR. |
| R4 | The `EmployeeSelect` typeahead lists up to 200 employees (`/admin/employees?per_page=200`). Larger deployments lose entries past page 1. | Same risk as M21's `EmployeeFilterCombobox`. Acceptable for v1; track as a follow-up across modules if any deployment crosses the threshold. |
| R5 | Same-origin deployment is a hard requirement of the ratified Q5 download mechanism; cross-origin deployments break the cookie-based auth on the anchor request. | Documented in spec.md's Session 2026-05-05 Q5 answer. The cross-origin path is explicitly deferred to a future module (would need either a signed-URL endpoint on M11 or a Service Worker that injects the cookie). |

---

**Plan complete.** Phase 0 research and Phase 1 contracts are in their own files; this document is the index. Next step: `/speckit-tasks 024`.
