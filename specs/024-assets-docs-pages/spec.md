# M24 — Asset & Document Pages

**Status:** `not-started`
**Layer:** frontend
**Depends on:** M19, M10, M11
**Required by:** _(none)_

---

## Spec

The asset and document management pages for the HR Dashboard. HR admins can list, search, filter, create, edit, assign, and return assets through a full CRUD interface. The documents section provides a hierarchical folder tree with file upload, assignment, and soft-delete/restore capabilities. All data comes from the V1 admin API endpoints built in M10 (Assets) and M11 (Documents). This is a PaaS module -- no plan gating, no feature flags.

---

## Clarifications

### Session 2026-05-05

- Q: The handoff design-system bundle ships V2 patterns (`hero-band`, `toolbar-v2`, `chip-row`, `stat-tile-v2`, dark/light tokens) but existing `apps/web` modules (Employees, Attendance, Requests) use vanilla shadcn/ui. Which approach should M024 take? → A: Match existing `apps/web` conventions — shadcn `DataTable`, `SearchInput`, `StatusBadge`, `ConfirmDialog`, `Pagination` and the tokens already in `globals.css`. The V2 bundle is reference material; a platform-wide V2 migration is a separate, out-of-scope effort.
- Q: Mobile responsive scope for these admin pages — partial degradation, full parity, or desktop-only? → A: **Full mobile parity at 375px.** Every page, dialog, and form ships a dedicated mobile layout: folder tree → drawer with a tap-to-open trigger; table views → card lists; toolbars stack with full-width search; sticky bottom action bar for primary actions on detail/edit pages; drag-drop upload zone falls back to a file-picker on touch devices.
- Q: How should soft-deleted documents be surfaced in the UI? → A: As a **"Trash" pseudo-folder pinned at the bottom of the folder tree**. Selecting it filters the document list to all soft-deleted documents across every folder (queried via `GET /admin/documents?deleted=true` or equivalent), each row offering a Restore action. The Trash node is visually distinguished (trash icon, separator above it) and is the only way to view deleted documents — they never appear in regular folder views, even with a toggle.
- Q: Folder tree fetch strategy — eager full tree, lazy on expand, or hybrid? → A: **Eager.** Single `GET /api/v1/admin/folders` (no `parent_id`) on tree mount returns the flat folder list; the client constructs the tree from `parent_id` references and caches it under `['folders', 'tree']`. Expand/collapse is purely client-side and instant; folder mutations (create/rename/delete/move) invalidate the single `['folders', 'tree']` query.
- Q: Document download mechanism — `apiFetch` → Blob → object URL, or browser-native anchor with `download`? → A: **Anchor with `href` + `download` attribute.** A `getDownloadUrl(id)` helper returns the absolute API URL `${API_BASE_URL}/admin/documents/${id}/download`; the click handler renders or programmatically clicks an `<a href={url} download rel="noopener">` element. Same-origin httpOnly cookies are sent automatically, the server streams with `Content-Disposition: attachment`, and the file never enters JS memory — supports the full 20 MB ceiling without progress UI. **Deployment requirement:** `apps/web` and `apps/api` must be served same-origin (via Next.js proxy/rewrite or shared host) so the browser includes the auth cookie on the anchor request; cross-origin deployments need a CORS pre-flight + `credentials: 'include'` on the fetch fallback (Option A) and are deferred.

### Session 2026-05-05 — plan-time follow-ups

These two follow-ups were raised during `/speckit-plan` Phase 0 research after discovering that the ratified Q3/Q4 clarifications assumed M11 endpoint behavior that does not match the shipped service. Recorded here per Constitution Principle II.

- Q (follow-up to Q4): The shipped M11 `GET /admin/folders` endpoint filters by `parentId: query.parent_id ?? null` — omitting `parent_id` returns **only root-level folders**, not the entire flat folder list. Q4 ratified eager full-tree fetch in a single call. Resolution? → A: **Extend M11's `FolderQuerySchema` with an opt-in `include_descendants?: boolean` flag (default `false`) and skip the parent filter when it is `true`.** This is a permitted cross-module edit under Constitution Principle III because the new flag is a direct consequence of M024's eager-fetch contract; the change is additive, default-off, and preserves all existing behavior. The `apps/api/src/document/folder.service.ts` `list()` query becomes `where: { deletedAt: null, ...(query.include_descendants ? {} : { parentId: query.parent_id ?? null }) }`. `useFolderTree()` calls `GET /admin/folders?include_descendants=true`. Until the M11 extension lands, M024 falls back to a recursive client-side fetch (one root call + one per expanded folder, results merged into a single `['folders', 'tree']` cache entry).
- Q (follow-up to Q3): Q3 specified that selecting Trash fires `GET /admin/documents?deleted=true` (or "equivalent flag"). The shipped M11 `DocumentQuerySchema` exposes `include_deleted?: boolean` which, when `true`, returns BOTH active and soft-deleted documents (no deleted-only mode). What is the "equivalent flag"? → A: **Extend M11's `DocumentQuerySchema` with a new `deleted_only?: boolean` flag (default `false`).** When set, the `where` clause adds `deletedAt: { not: null }` and disables the default `deletedAt: null` filter. Mutually exclusive with `include_deleted`; passing both is a 422. Same Principle III justification as the folder follow-up — additive, default-off, preserves backward compatibility. The Trash pseudo-folder fires `GET /admin/documents?deleted_only=true&page=…&per_page=…`. Until the M11 extension lands, the fallback is `?include_deleted=true` followed by client-side filtering to `deleted_at !== null`; pagination is approximate in that fallback and the AC explicitly notes "until M11 extension lands."

---

## Scope

### In scope
- Asset list page with TanStack Table (search, filter by category/status/condition, sort, pagination)
- Asset create/edit form (React Hook Form + Zod validation)
- Asset detail page with full info and assignment section
- AssignDialog for assigning an asset to an employee (employee searchable select)
- ReturnDialog for returning an asset from an employee
- Document list page with folder tree sidebar and document grid/list view toggle
- FolderTree component (expandable/collapsible, nested structure)
- CreateFolderDialog for creating folders (with parent folder selection)
- UploadDialog for document upload (drag-drop zone, multi-file, title, description, folder select, employee assign)
- AssignDocumentDialog for assigning a document to a specific employee
- Document soft-delete and restore actions
- API client functions for asset and document endpoints
- TanStack Query hooks for data fetching and mutations
- Translation keys for all asset and document UI text

### Out of scope
- Backend API endpoints (built in M10 and M11)
- Asset depreciation or financial tracking
- Document versioning
- Document preview/rendering in browser
- Bulk asset import
- Employee Portal asset/document views (M31)
- V2 design-system tokens / patterns (`hero-band`, `toolbar-v2`, `chip-row`, `stat-tile-v2`, dark theme) — visual design follows the existing shadcn/ui conventions already used by Employees, Attendance, and Requests; platform-wide V2 migration is a separate effort

---

## Database Tables

_No database tables -- this is a frontend-only module. Consumes API from M10 and M11._

---

## API Endpoints (Consumed)

### Assets (from M10)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/assets` | Paginated list with filters |
| POST | `/api/v1/admin/assets` | Create asset |
| GET | `/api/v1/admin/assets/:id` | View asset detail |
| PATCH | `/api/v1/admin/assets/:id` | Update asset |
| DELETE | `/api/v1/admin/assets/:id` | Delete asset |
| POST | `/api/v1/admin/assets/:id/assign` | Assign to employee |
| POST | `/api/v1/admin/assets/:id/return` | Return from employee |

### Documents (from M11)

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/admin/folders` | List folders (filterable by parent_id) |
| GET | `/api/v1/admin/folders/:id` | Get folder with children and doc count |
| POST | `/api/v1/admin/folders` | Create folder |
| PATCH | `/api/v1/admin/folders/:id` | Update folder (rename, move) |
| DELETE | `/api/v1/admin/folders/:id` | Delete folder (must be empty) |
| GET | `/api/v1/admin/documents` | Paginated document list with filters |
| POST | `/api/v1/admin/documents` | Create document with file upload |
| GET | `/api/v1/admin/documents/:id` | View document detail |
| PATCH | `/api/v1/admin/documents/:id` | Update document metadata |
| DELETE | `/api/v1/admin/documents/:id` | Soft-delete document |
| POST | `/api/v1/admin/documents/:id/restore` | Restore soft-deleted document |
| GET | `/api/v1/admin/documents/:id/download` | Download document file |

---

## Resource Shapes (Expected from API)

### Asset

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "name": "MacBook Pro 16\"",
  "description": "M3 Pro, 18GB RAM",
  "serial_number": "C02ZX1234567",
  "category": "Laptop",
  "status": "assigned",
  "condition": "good",
  "purchase_date": "2024-06-15",
  "purchase_cost": 2499.00,
  "warranty_expires_at": "2027-06-15",
  "assigned_to": { "id": "uuid", "name": "Ahmed Essam", "employee_id": "EMP005" },
  "assigned_at": "2024-07-01T10:00:00Z",
  "created_at": "2024-06-15T10:00:00Z",
  "updated_at": "2024-07-01T10:00:00Z"
}
```

### Folder

```json
{
  "id": "uuid",
  "name": "HR Policies",
  "parent_id": null,
  "children": [],
  "documents_count": 5,
  "created_at": "2024-01-01T00:00:00Z"
}
```

### Document

```json
{
  "id": "uuid",
  "title": "Employment Contract",
  "description": "Standard employment contract template",
  "folder": { "id": "uuid", "name": "HR Policies" },
  "file": { "id": "uuid", "original_name": "contract.pdf", "mime_type": "application/pdf", "size": 245000 },
  "assigned_to": { "id": "uuid", "name": "Ahmed Essam", "employee_id": "EMP005" },
  "created_at": "2024-01-15T10:00:00Z",
  "updated_at": "2024-01-15T10:00:00Z"
}
```

---

## Frontend Pages

| Page | Route | Key Components |
|---|---|---|
| Asset List | `app/[locale]/(dashboard)/assets/page.tsx` | `AssetTable`, `AssetFilters` |
| Create Asset | `app/[locale]/(dashboard)/assets/new/page.tsx` | `AssetForm` |
| Asset Detail | `app/[locale]/(dashboard)/assets/[id]/page.tsx` | `AssetDetailCard` |
| Edit Asset | `app/[locale]/(dashboard)/assets/[id]/edit/page.tsx` | `AssetForm` (prefilled) |
| Document List | `app/[locale]/(dashboard)/documents/page.tsx` | `FolderTree`, `DocumentList`, `ViewToggle` |

---

## Component Specifications

### AssetTable.tsx (`components/dashboard/assets/AssetTable.tsx`)
- TanStack Table with columns: Name, Serial Number, Category, Status, Condition, Assignee, Purchase Date, Actions
- Search by name or serial number (debounced via `SearchInput`)
- Filter by: category (text input with autocomplete over observed values), status (select: available/assigned/under_repair/retired), condition (select: excellent/good/fair/poor — matches M10 `AssetCondition` enum)
- Sortable columns: name, category, status, purchase_date, created_at
- Status badges: Available (green), Assigned (blue), Under Repair (yellow), Retired (gray)
- Condition badges: Excellent (green), Good (blue), Fair (yellow), Poor (red)
- Row click navigates to asset detail page
- Toolbar: search input, filter dropdowns, "Add Asset" button
- Pagination via shared `Pagination` component

### AssetForm.tsx (`components/dashboard/assets/AssetForm.tsx`)
- React Hook Form with Zod schema validation
- Fields: name, description (textarea), serial_number, category (select or text input), condition (select), purchase_date (date picker), purchase_cost (number), warranty_expires_at (date picker)
- Used for both create (empty) and edit (prefilled) flows
- Submit triggers `useCreateAsset` or `useUpdateAsset` mutation

### AssetDetailCard.tsx (`components/dashboard/assets/AssetDetailCard.tsx`)
- Header: asset name, serial number, status badge, condition badge
- Details grid: category, purchase date, purchase cost, warranty expiry
- Assignment section: current assignee (if assigned) with "Return" button, or "Assign" button (if available)
- Action buttons: Edit, Delete (only if status is available or retired)

### AssignDialog.tsx (`components/dashboard/assets/AssignDialog.tsx`)
- Modal dialog triggered from detail page
- Employee searchable select (fetches from `/api/v1/admin/employees` with search param)
- Confirm button calls `POST /api/v1/admin/assets/:id/assign`
- On success: invalidates asset queries, closes dialog, shows success toast

### ReturnDialog.tsx (`components/dashboard/assets/ReturnDialog.tsx`)
- Modal dialog with confirmation message showing current assignee name
- Confirm button calls `POST /api/v1/admin/assets/:id/return`
- On success: invalidates asset queries, closes dialog, shows success toast

### FolderTree.tsx (`components/dashboard/documents/FolderTree.tsx`)
- Recursive tree component rendering folders with expand/collapse toggle
- Eager fetch: a single `GET /api/v1/admin/folders?include_descendants=true` on mount returns the flat folder list across the entire hierarchy (the `include_descendants` flag is added to M11 in this PR — see Session 2026-05-05 plan-time follow-up Q1). The client builds the tree from `parent_id` references via a pure `buildFolderTree(folders)` helper and caches the structured tree under TanStack Query key `['folders', 'tree']`. Expand/collapse is purely client-side — no further requests are made when a node is opened.
- Folder mutations (create / rename / delete / move) invalidate the single `['folders', 'tree']` query so the tree re-renders consistently
- Selected folder highlighted with accent background
- Clicking a folder filters the document list by folder_id
- Context menu (right-click or kebab icon): Rename, Delete
- "New Folder" button at the top of the tree
- **Trash pseudo-folder** pinned at the bottom of the tree (separator above it, trash icon, label `documents.trash.title`). It is not a real folder — it has no `id`, cannot be renamed, deleted, or have children/documents created inside it. Clicking it sets the document list into "trash mode": fetches `GET /api/v1/admin/documents?deleted_only=true` (the `deleted_only` flag is added to M11 in this PR — see Session 2026-05-05 plan-time follow-up Q2; mutually exclusive with `include_deleted`) and renders only soft-deleted documents across all folders; each row offers `Restore` as the sole primary action (no Edit/Assign/Download). Other folder context menus and the "New Folder" button are disabled while Trash is selected.

### DocumentList.tsx (`components/dashboard/documents/DocumentList.tsx`)
- Grid view (cards) or list view (table) toggle via `ViewToggle`
- Each item shows: file icon (by mime type), title, description, assignee name, file size, created date
- Actions per document depend on `mode`:
  - `mode="active"` (regular folder selected, default): Download, Edit, Assign, Delete (soft-delete). The `Download` action is rendered as an `<a href={documentsApi.getDownloadUrl(doc.id)} download rel="noopener">` element wrapped around an icon button — clicking it triggers a browser-native download with the auth cookie sent automatically; no Blob is loaded into JS memory
  - `mode="trash"` (Trash pseudo-folder selected): Restore only — Download/Edit/Assign/Delete are hidden
- In trash mode, items render with a slightly muted appearance (e.g. reduced opacity on the file icon) and an additional "Deleted on" timestamp column/line
- Pagination via shared `Pagination` component

### UploadDialog.tsx (`components/dashboard/documents/UploadDialog.tsx`)
- Modal dialog for document creation
- Drag-drop zone accepting files up to 20MB (pdf, doc, docx, xls, xlsx, ppt, pptx, jpg, jpeg, png, zip)
- Fields: title (auto-filled from filename), description (textarea), folder select (from folder tree), assigned_to (employee searchable select, optional)
- Multi-file upload: each file creates a separate document with shared folder/assignee
- Progress indicator per file during upload via an XHR-based `uploadWithProgress(url, formData, onProgress)` helper (the `fetch` API does not expose upload progress events portably; XHR is the canonical browser path). Same-origin httpOnly cookies are sent automatically. See research.md §4.
- Uses `FormData` for the request body

### CreateFolderDialog.tsx (`components/dashboard/documents/CreateFolderDialog.tsx`)
- Modal dialog with name input and parent folder select (optional, null = root)
- Validates name is not empty
- On success: invalidates folder queries, expands parent in tree

### AssignDocumentDialog.tsx (`components/dashboard/documents/AssignDocumentDialog.tsx`)
- Modal dialog to assign a document to an employee
- Employee searchable select
- Calls `PATCH /api/v1/admin/documents/:id` with `assigned_to` field

---

## API Client (`lib/api/dashboard/assets.ts`)

> **Note on style**: the snippets below are *illustrative*. The repo's actual convention (see `apps/web/lib/api/dashboard/employees.ts`) is **named function exports** — `listAssets`, `createAsset`, etc. — not an object export. The plan and contracts use the canonical style; treat the operation set, parameters, and return shapes here as the contract, not the export form.

```ts
import { apiFetch } from '../client'

export const assetsApi = {
  list: (params?: AssetFilters) =>
    apiFetch<PaginatedResponse<Asset>>(`/admin/assets?${qs(params)}`),

  get: (id: string) =>
    apiFetch<DataResponse<Asset>>(`/admin/assets/${id}`),

  create: (data: CreateAssetPayload) =>
    apiFetch<DataResponse<Asset>>('/admin/assets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateAssetPayload) =>
    apiFetch<DataResponse<Asset>>(`/admin/assets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiFetch(`/admin/assets/${id}`, { method: 'DELETE' }),

  assign: (id: string, employeeId: string) =>
    apiFetch(`/admin/assets/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ employee_id: employeeId }),
    }),

  return: (id: string) =>
    apiFetch(`/admin/assets/${id}/return`, { method: 'POST' }),
}
```

### `lib/api/dashboard/documents.ts`

```ts
export const foldersApi = {
  list: (parentId?: string) =>
    apiFetch<DataResponse<Folder[]>>(`/admin/folders${parentId ? `?parent_id=${parentId}` : ''}`),

  get: (id: string) =>
    apiFetch<DataResponse<Folder>>(`/admin/folders/${id}`),

  create: (data: { name: string; parent_id?: string }) =>
    apiFetch<DataResponse<Folder>>('/admin/folders', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: { name?: string; parent_id?: string }) =>
    apiFetch<DataResponse<Folder>>(`/admin/folders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiFetch(`/admin/folders/${id}`, { method: 'DELETE' }),
}

export const documentsApi = {
  list: (params?: DocumentFilters) =>
    apiFetch<PaginatedResponse<Document>>(`/admin/documents?${qs(params)}`),

  get: (id: string) =>
    apiFetch<DataResponse<Document>>(`/admin/documents/${id}`),

  create: (formData: FormData) =>
    apiFetch<DataResponse<Document>>('/admin/documents', {
      method: 'POST',
      body: formData,
      headers: {},
    }),

  update: (id: string, data: UpdateDocumentPayload) =>
    apiFetch<DataResponse<Document>>(`/admin/documents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  softDelete: (id: string) =>
    apiFetch(`/admin/documents/${id}`, { method: 'DELETE' }),

  restore: (id: string) =>
    apiFetch(`/admin/documents/${id}/restore`, { method: 'POST' }),

  // Download is intentionally NOT routed through `apiFetch`. The browser needs
  // to receive the streamed `Content-Disposition: attachment` response directly
  // so files of any size flow through without ever entering JS memory.
  // Same-origin httpOnly cookies are sent automatically by the browser when
  // the anchor is activated. Consumers render an `<a href download rel="noopener">`
  // element (or call `window.location.assign(url)` from a click handler).
  getDownloadUrl: (id: string): string =>
    `${process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api/v1'}/admin/documents/${id}/download`,
}
```

---

## Hooks (`lib/hooks/dashboard/useAssets.ts`)

```ts
export function useAssets(filters?: AssetFilters) {
  return useQuery({
    queryKey: ['assets', filters],
    queryFn: () => assetsApi.list(filters),
  })
}

export function useAsset(id: string) {
  return useQuery({
    queryKey: ['assets', id],
    queryFn: () => assetsApi.get(id),
    enabled: !!id,
  })
}

export function useCreateAsset() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: assetsApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['assets'] }),
  })
}

export function useUpdateAsset(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateAssetPayload) => assetsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assets'] })
      queryClient.invalidateQueries({ queryKey: ['assets', id] })
    },
  })
}

export function useAssignAsset() {
  const queryClient = useQueryClient()
  return useMutation({
    // The DTO field name is snake_case (`employee_id`) per @hrm/dto AssignAssetDto;
    // the hook accepts the typed DTO directly.
    mutationFn: ({ id, data }: { id: string; data: AssignAssetDto }) =>
      assetsApi.assign(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['assets'] }),
  })
}

export function useReturnAsset() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => assetsApi.return(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['assets'] }),
  })
}
```

### `lib/hooks/dashboard/useDocuments.ts`

```ts
// Eager full-tree fetch — one query for the entire folder hierarchy.
// `buildFolderTree` is a pure helper that turns the flat list into nested
// `FolderNode[]` based on `parent_id` references.
export function useFolderTree() {
  return useQuery({
    queryKey: ['folders', 'tree'],
    queryFn: async () => {
      const res = await foldersApi.list() // no parent_id
      return buildFolderTree(res.data)
    },
    staleTime: 60_000,
  })
}

// Optional secondary hook used by `CreateFolderDialog` parent picker — fetches
// the same flat list but exposed without tree construction. Reuses the cached
// list when available.
export function useFolders() {
  return useQuery({
    queryKey: ['folders', 'list'],
    queryFn: () => foldersApi.list(),
  })
}

export function useDocuments(filters?: DocumentFilters) {
  return useQuery({
    queryKey: ['documents', filters],
    queryFn: () => documentsApi.list(filters),
  })
}

export function useUploadDocument() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: documentsApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] })
      queryClient.invalidateQueries({ queryKey: ['folders'] })
    },
  })
}

export function useSoftDeleteDocument() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: documentsApi.softDelete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['documents'] }),
  })
}

export function useRestoreDocument() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: documentsApi.restore,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['documents'] }),
  })
}
```

---

## Translation Keys

```json
{
  "assets": {
    "title": "Assets",
    "add": "Add Asset",
    "search": "Search by name or serial number...",
    "noAssets": "No assets found",
    "columns": {
      "name": "Name",
      "serialNumber": "Serial Number",
      "category": "Category",
      "status": "Status",
      "condition": "Condition",
      "assignee": "Assignee",
      "purchaseDate": "Purchase Date",
      "actions": "Actions"
    },
    "filters": {
      "category": "Category",
      "status": "Status",
      "condition": "Condition",
      "allCategories": "All Categories",
      "allStatuses": "All Statuses",
      "allConditions": "All Conditions"
    },
    "status": {
      "available": "Available",
      "assigned": "Assigned",
      "under_repair": "Under Repair",
      "retired": "Retired"
    },
    "condition": {
      "excellent": "Excellent",
      "good": "Good",
      "fair": "Fair",
      "poor": "Poor"
    },
    "form": {
      "createTitle": "Add New Asset",
      "editTitle": "Edit Asset",
      "name": "Asset Name",
      "description": "Description",
      "serialNumber": "Serial Number",
      "category": "Category",
      "condition": "Condition",
      "purchaseDate": "Purchase Date",
      "purchaseCost": "Purchase Cost",
      "warrantyExpiry": "Warranty Expiry"
    },
    "assign": {
      "title": "Assign Asset",
      "selectEmployee": "Select Employee",
      "confirm": "Assign"
    },
    "return": {
      "title": "Return Asset",
      "message": "Return this asset from {employee}?",
      "confirm": "Return"
    }
  },
  "documents": {
    "title": "Documents",
    "upload": "Upload Document",
    "newFolder": "New Folder",
    "search": "Search documents...",
    "noDocuments": "No documents found",
    "gridView": "Grid View",
    "listView": "List View",
    "trash": {
      "title": "Trash",
      "empty": "Trash is empty",
      "deletedOn": "Deleted on {date}",
      "restoreConfirm": "Restore this document to its original folder?"
    },
    "folder": {
      "createTitle": "Create Folder",
      "name": "Folder Name",
      "parent": "Parent Folder",
      "root": "Root",
      "rename": "Rename",
      "delete": "Delete",
      "deleteConfirm": "Delete this folder? It must be empty.",
      "notEmpty": "Folder is not empty and cannot be deleted"
    },
    "uploadDialog": {
      "title": "Upload Documents",
      "dropzone": "Drop files here or click to browse",
      "maxSize": "Maximum file size: 20MB",
      "allowedTypes": "PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, JPG, PNG, ZIP",
      "documentTitle": "Title",
      "description": "Description",
      "folder": "Folder",
      "assignTo": "Assign To",
      "uploading": "Uploading..."
    },
    "actions": {
      "download": "Download",
      "edit": "Edit",
      "assign": "Assign",
      "delete": "Delete",
      "restore": "Restore"
    },
    "assignDialog": {
      "title": "Assign Document",
      "selectEmployee": "Select Employee",
      "confirm": "Assign"
    }
  }
}
```

---

## Files to Create

### Frontend

```
app/[locale]/(dashboard)/assets/
├── page.tsx                              # Asset list page
├── new/
│   └── page.tsx                          # Create asset page
└── [id]/
    ├── page.tsx                          # Asset detail page
    └── edit/
        └── page.tsx                      # Edit asset page

app/[locale]/(dashboard)/documents/
└── page.tsx                              # Document list with folder tree

components/dashboard/assets/
├── AssetTable.tsx                        # TanStack Table with search/filter/sort
├── AssetForm.tsx                         # React Hook Form for create/edit
├── AssetDetailCard.tsx                   # Detail page header + info
├── AssetFilters.tsx                      # Filter bar (category, status, condition)
├── AssignDialog.tsx                      # Assign asset to employee dialog
└── ReturnDialog.tsx                      # Return asset confirmation dialog

components/dashboard/documents/
├── FolderTree.tsx                        # Recursive expandable folder tree
├── DocumentList.tsx                      # Grid/list view of documents
├── ViewToggle.tsx                        # Grid/list view toggle button
├── UploadDialog.tsx                      # Multi-file upload dialog
├── CreateFolderDialog.tsx                # Create new folder dialog
└── AssignDocumentDialog.tsx              # Assign document to employee dialog

lib/api/dashboard/assets.ts               # Asset API client functions
lib/api/dashboard/documents.ts            # Document & folder API client functions
lib/hooks/dashboard/useAssets.ts          # TanStack Query hooks for assets
lib/hooks/dashboard/useDocuments.ts       # TanStack Query hooks for documents
```

---

## Files to Reuse

| Existing File | How to Use |
|---|---|
| `components/shared/DataTable.tsx` | Base table wrapper used by `AssetTable` |
| `components/shared/Pagination.tsx` | Pagination controls for both lists |
| `components/shared/SearchInput.tsx` | Debounced search in asset list toolbar |
| `components/shared/StatusBadge.tsx` | Status and condition display |
| `components/shared/ConfirmDialog.tsx` | Delete confirmation dialogs |
| `lib/api/client.ts` | Base `apiFetch` function |
| `@hrm/types` | `Asset`, `Document`, `Folder` types |

---

## Implementation Steps

1. Create `lib/api/dashboard/assets.ts` with all asset API client functions
2. Create `lib/api/dashboard/documents.ts` with all folder and document API client functions
3. Create `lib/hooks/dashboard/useAssets.ts` with query and mutation hooks
4. Create `lib/hooks/dashboard/useDocuments.ts` with query and mutation hooks
5. Build `AssetTable.tsx` with TanStack Table, columns, search, filters, and sort
6. Build `AssetForm.tsx` with React Hook Form + Zod validation
7. Build `AssetDetailCard.tsx` with assignment section
8. Build `AssignDialog.tsx` and `ReturnDialog.tsx`
9. Build `FolderTree.tsx` with recursive expand/collapse, eager full-tree fetch via `useFolderTree()`, and a pure `buildFolderTree(folders)` helper that turns the flat list into nested `FolderNode[]`. Pin the Trash pseudo-folder at the bottom of the rendered tree.
10. Build `DocumentList.tsx` with grid/list toggle
11. Build `UploadDialog.tsx` with drag-drop and multi-file support
12. Build `CreateFolderDialog.tsx` and `AssignDocumentDialog.tsx`
13. Create all route pages composing the components
14. Add all translation keys to `messages/en.json` and `messages/ar.json`
15. Verify RTL layout, logical CSS properties, and responsive behavior

---

## Acceptance Criteria

- [ ] Asset list loads with pagination and displays correct data
- [ ] Asset search by name or serial number filters with debounce
- [ ] Asset filter by category, status, and condition works correctly
- [ ] Asset sorting by name, category, status, purchase_date works
- [ ] "Add Asset" navigates to create form; form validates all required fields
- [ ] Successful asset create redirects to asset detail page
- [ ] Asset edit form is prefilled with existing data and saves correctly
- [ ] Asset detail page shows full info with status and condition badges
- [ ] Assign dialog opens from detail page, allows employee search and selection
- [ ] Assign triggers status change from available to assigned
- [ ] Return dialog confirms and triggers status change from assigned to available
- [ ] Delete only enabled when asset status is available or retired
- [ ] Document page shows folder tree in sidebar with expandable/collapsible folders
- [ ] Clicking a folder filters document list to that folder
- [ ] Grid/list view toggle works and persists preference
- [ ] Upload dialog accepts drag-drop files within size and type constraints
- [ ] Multi-file upload creates individual documents with progress indicators
- [ ] Create folder dialog creates folder and updates tree
- [ ] Folder tree renders a "Trash" pseudo-folder pinned at the bottom (separator + trash icon)
- [ ] Selecting the Trash pseudo-folder lists all soft-deleted documents across every folder; document list switches into trash mode
- [ ] In trash mode, each row offers only a `Restore` action (no Download/Edit/Assign/Delete); "New Folder" and folder context menus are disabled
- [ ] Soft-deleted documents do not appear in any regular folder view — only inside Trash
- [ ] Document download triggers a browser-native file download (anchor `href` + `download`); no Blob is loaded into JS memory; works for files up to the 20 MB API ceiling
- [ ] Assign document dialog updates document assignee
- [ ] All text strings come from `next-intl` translations
- [ ] All CSS uses logical properties only (`ms-`/`me-`/`ps-`/`pe-`)
- [ ] RTL layout works correctly (folder tree on right side in Arabic)
- [ ] **Bilingual rendering verified (Constitution Principle VI):** loading every M024 route under the `/ar/` locale prefix renders Arabic strings throughout — page headers, table column labels, status/condition badges, action buttons, dialog titles/bodies, validation error messages, empty-state copy, and toast text. No English fallbacks anywhere in the user-visible flow.
- [ ] Both `messages/en.json` and `messages/ar.json` contain every key under `assets.*` and `documents.*` (including `documents.trash.*`) — same key set in both files; CI key-parity check passes
- [ ] Mobile responsive at 375px width with full feature parity:
  - [ ] Asset list: table degrades to a card list (one card per asset) with all columns surfaced; toolbar stacks (search full-width, filters on a second row, "Add Asset" as a sticky FAB or bottom bar button)
  - [ ] Asset detail/edit: form fields stack 1-column; primary action (`Save`, `Assign`, `Return`, `Delete`) lives in a sticky bottom action bar
  - [ ] Documents: folder tree collapses to a drawer opened by a tap trigger in the toolbar; selected folder name shown in the trigger
  - [ ] Document grid/list: defaults to list view on <768px; both views render correctly at 375px
  - [ ] Upload dialog: drag-drop zone falls back to a file-picker on touch devices; multi-file progress list scrolls vertically without horizontal overflow
  - [ ] All dialogs (`AssignDialog`, `ReturnDialog`, `CreateFolderDialog`, `AssignDocumentDialog`, `ConfirmDialog`) render correctly at 375px with employee searchable selects fully usable on touch
- [ ] Verified at 375 px and 768 px breakpoints in both `en` and `ar` locales (no overflow, no truncated controls)

---

## Log

| Date | Event | Notes |
|---|---|---|
