# Phase 1 — Data Model: M24 Asset & Document Pages

This document describes the **frontend** data model for M24. Server-side persistence shapes are defined by M10 and M11 and are not duplicated here. Everything below is either:

- A re-export of an `@hrm/types` shape (the API contract — single source of truth), or
- A purely client-side type used by M024 components / hooks.

## A. Shared types re-exported from `@hrm/types`

These are imported directly from `@hrm/types`; M024 does NOT redeclare them.

### Asset (M10)

```ts
import type {
  AdminAssetResource,
  AssetStatus,        // 'available' | 'assigned' | 'under_repair' | 'retired'
  AssetCondition,     // 'excellent' | 'good' | 'fair' | 'poor'
  AssigneeSummary,    // { id, name, employee_id }
} from '@hrm/types';
```

`AdminAssetResource` carries:
- `id`, `asset_id` (e.g. `AST000001`), `name`, `description`, `serial_number`
- `brand`, `model`, `location`, `category` (free-text string)
- `status: AssetStatus`, `condition: AssetCondition`, `is_active`
- `purchase_date`, `purchase_cost`, `warranty_months`, `warranty_expires_at`
- `assigned_to: AssigneeSummary | null`, `assigned_at`
- `created_at`, `updated_at`

### Document (M11)

```ts
import type {
  FolderResource,         // { id, name, description, color, is_private, parent_id, created_by, children_count, documents_count, children?, created_at, updated_at }
  FolderChildSummary,     // { id, name, parent_id, children_count, documents_count }
  FolderSummary,          // { id, name }
  DocumentResource,       // { id, title, description, folder, file, assigned_to, is_private, created_by, metadata, last_accessed_at, deleted_at, created_at, updated_at }
  FileSummary,            // { id, original_name, mime_type, size }
  CreatorSummary,         // { id, name }
  DocumentListResponse,   // { data: DocumentResource[], meta: PaginationMeta }
} from '@hrm/types';
```

### Pagination + envelope

```ts
import type { ApiResponse, PaginatedResponse, PaginationMeta } from '@hrm/types';
```

## B. M024-local types

Defined in the M024 contracts directory and consumed by components / hooks.

### B.1 — Folder tree node

The flat `FolderResource[]` returned by M11 is converted into a nested tree client-side via `buildFolderTree(folders)`.

```ts
// Lives in: apps/web/lib/helpers/buildFolderTree.ts
export interface FolderNode {
  id: string;
  name: string;
  parent_id: string | null;
  color: string;                  // hex, defaults to '#1976D2'
  is_private: boolean;
  children: FolderNode[];
  childrenCount: number;          // mirrored from FolderResource.children_count
  documentsCount: number;         // mirrored from FolderResource.documents_count
  /** Set when parent_id references a folder absent from the input list. */
  _orphan?: true;
}
```

### B.2 — Asset filter state (URL-syncable)

```ts
// Lives in: contracts/assets.api.ts
export interface AssetFilterState {
  search?: string;            // matches name OR serial_number on the API side
  category?: string;          // free-text match
  status?: AssetStatus;
  condition?: AssetCondition;
  sort_by?: 'name' | 'category' | 'status' | 'purchase_date' | 'created_at';
  sort_order?: 'asc' | 'desc';
  page?: number;              // 1-based
  per_page?: number;          // default 15, max 100
}
```

### B.3 — Document filter state (URL-syncable)

```ts
// Lives in: contracts/documents.api.ts
export interface DocumentFilterState {
  search?: string;            // matches title (and description if M11 supports it)
  folder_id?: string;         // selected folder; absent = root or unfiltered
  assigned_to?: string;
  file_type?: 'pdf' | 'doc' | 'docx' | 'xls' | 'xlsx' | 'ppt' | 'pptx' | 'jpg' | 'jpeg' | 'png' | 'zip';
  sort_by?: 'title' | 'created_at' | 'updated_at';
  sort_order?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
  /** Drives M11 query params: 'active' → no flag; 'trash' → ?deleted_only=true. */
  mode?: 'active' | 'trash';
}
```

### B.4 — Document list mode

```ts
// Lives in: contracts/documents.api.ts
export type DocumentListMode = 'active' | 'trash';
```

Drives `DocumentList` action visibility:

| `mode` | Actions per row |
|---|---|
| `active` | Download, Edit, Assign, Delete |
| `trash` | Restore (only) |

### B.5 — Upload progress

```ts
// Lives in: contracts/documents.api.ts
export interface UploadProgress {
  fileName: string;
  total: number;          // bytes (file.size)
  transferred: number;    // bytes uploaded so far
  status: 'queued' | 'uploading' | 'success' | 'failed';
  error?: string;         // populated when status = 'failed'
  documentId?: string;    // populated when status = 'success'
}
```

### B.6 — TanStack Query key factories

```ts
// contracts/assets.api.ts
export const assetsKeys = {
  all: ['assets'] as const,
  list: (filters: AssetFilterState) => [...assetsKeys.all, 'list', filters] as const,
  detail: (id: string) => [...assetsKeys.all, 'detail', id] as const,
};

// contracts/documents.api.ts
export const foldersKeys = {
  all: ['folders'] as const,
  tree: () => [...foldersKeys.all, 'tree'] as const,
  list: () => [...foldersKeys.all, 'list'] as const,
  detail: (id: string) => [...foldersKeys.all, 'detail', id] as const,
};

export const documentsKeys = {
  all: ['documents'] as const,
  list: (filters: DocumentFilterState) => [...documentsKeys.all, 'list', filters] as const,
  detail: (id: string) => [...documentsKeys.all, 'detail', id] as const,
};
```

### B.7 — Form value shapes

React Hook Form value types are derived from the corresponding Zod schemas via `z.infer<typeof Schema>`. M024 does not redeclare them; the form components import the schema directly:

```ts
import { CreateAssetSchema, UpdateAssetSchema } from '@hrm/dto';
type AssetFormValues = z.infer<typeof CreateAssetSchema | typeof UpdateAssetSchema>;
```

Same pattern for `CreateFolderSchema` / `UpdateFolderSchema` and `UploadDocumentSchema` (sourced from M11's `CreateDocumentSchema`).

### B.8 — View toggle preference

Persisted client-side under a single string key:

```ts
// localStorage key: 'documents.viewMode'
type ViewMode = 'grid' | 'list';
```

The `ViewToggle` component reads/writes this key; SSR fallback is `'list'`.

## C. State distribution (where each piece lives)

| Concern | Storage | Notes |
|---|---|---|
| Asset list / detail data | TanStack Query cache (`assetsKeys`) | Server-source; invalidated by mutations |
| Folder tree | TanStack Query cache (`foldersKeys.tree()`) | Single eager fetch; `staleTime: 60_000`; invalidated by folder mutations |
| Folder flat list | TanStack Query cache (`foldersKeys.list()`) | Used by `CreateFolderDialog` parent picker |
| Document list (active or trash) | TanStack Query cache (`documentsKeys.list(filters)`) | `mode` is part of the filters key |
| Document detail | TanStack Query cache (`documentsKeys.detail(id)`) | |
| Upload progress | Local `useState<Record<string, UploadProgress>>` inside `UploadDialog` | Discarded on close |
| Selected folder (UI) | Local `useState<string \| 'trash' \| null>` in `DocumentsPageClient` + URL search-param sync | `null` = root |
| Document list mode | Derived from selected folder (`'trash'` if `selectedFolder === 'trash'`, else `'active'`) | |
| View mode (grid/list) | `localStorage` (`'documents.viewMode'`) + local `useState` | Hydration-safe with SSR `'list'` fallback |
| Asset / document filter state | URL `searchParams` + local mirror via `useState` | Server-rendered initial state seeded from `searchParams` |
| Current admin permissions | `useAuthStore` (Zustand) | Read via `usePermission()` |
| Toasts | `useUIStore` (Zustand) → sonner | Per project rules — never call `toast()` directly |

## D. Derived metadata

### D.1 — File-size formatting

`formatFileSize(bytes: number, locale: string): string` lives in `apps/web/lib/format.ts` (extends the existing helpers). Outputs e.g. `'2.4 MB'` or Arabic `'٢٫٤ ميجابايت'`. Used by `DocumentCard` and the list view.

### D.2 — Mime → icon map

`getMimeIcon(mime: string): LucideIcon` (pure helper, see `plan.md`). Outputs:

| Mime | Icon |
|---|---|
| `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | `FileText` |
| `application/vnd.ms-excel`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` | `FileSpreadsheet` |
| `application/vnd.ms-powerpoint`, `application/vnd.openxmlformats-officedocument.presentationml.presentation` | `Presentation` |
| `image/*` | `FileImage` |
| `application/zip`, `application/x-zip-compressed` | `FileArchive` |
| (default) | `File` |

### D.3 — Asset status / condition badge variants

The existing `StatusBadge` component receives the literal status / condition string and resolves to a Tailwind variant via its internal map. M024 extends that map (in `StatusBadge.tsx`) with the asset-specific values if not already present:

| Status | Variant (token-resolved color) |
|---|---|
| `available` | success (green) |
| `assigned` | info (blue) |
| `under_repair` | warning (amber) |
| `retired` | neutral (gray) |

| Condition | Variant |
|---|---|
| `excellent` | success |
| `good` | info |
| `fair` | warning |
| `poor` | destructive (red) |

If `StatusBadge.tsx` does not already include these maps, M024 adds them. This is a non-cross-module touch (M21 / M20 also extended `StatusBadge` for their domain values; the file is shared and additions are accumulative).

## E. Validation rules (client-side mirrors of server contracts)

The Zod schemas in `@hrm/dto` are the source of truth for validation. The frontend reuses them via `zodResolver(Schema)` in React Hook Form. M024 adds these client-only validation behaviors on top:

- **`UploadDialog` file pre-check**: each dropped/selected file is validated before queueing — `file.size <= 20 * 1024 * 1024` AND `extension(file.name) ∈ ALLOWED_FILE_EXTENSIONS` (imported from `@hrm/dto/document`). Rejected files render an inline error row in the upload list with a "Remove" action; valid files queue for upload.
- **`AssetForm` purchase-cost format**: number input restricted to non-negative; locale-aware decimal separator handled by the `Input type="number"` element.
- **`CreateFolderDialog` name uniqueness**: defers to the server (M11 returns 409 with `messageKey: 'document.folder_name_in_use'`); frontend maps that to a `setError('name', ...)` highlight, no client-side dedupe.

## F. Cache invalidation matrix

| Mutation | Invalidates |
|---|---|
| `useCreateAsset`, `useUpdateAsset`, `useDeleteAsset`, `useAssignAsset`, `useReturnAsset` | `assetsKeys.all` (all lists) and, for update/assign/return/delete, `assetsKeys.detail(id)` |
| `useCreateFolder`, `useUpdateFolder`, `useDeleteFolder` | `foldersKeys.tree()` AND `foldersKeys.list()` AND (for update/delete) `foldersKeys.detail(id)`. Also invalidates `documentsKeys.all` because document.folder.name may now be stale |
| `useUploadDocument` | `documentsKeys.all` AND `foldersKeys.tree()` (folder document counts changed) |
| `useUpdateDocument`, `useSoftDeleteDocument`, `useRestoreDocument` | `documentsKeys.all` AND, for soft-delete/restore, `foldersKeys.tree()` (folder document counts changed) |

---

**Data model complete.** No persisted client state beyond the view-mode preference and the URL search-param-mirrored filters. All server data flows through TanStack Query with explicit invalidation rules.
