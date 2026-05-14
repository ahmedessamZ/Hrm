/**
 * M24 contract — Folder + Document API client and TanStack Query hook signatures.
 *
 * Defines the shapes that
 * `apps/web/lib/api/dashboard/folders.ts`,
 * `apps/web/lib/api/dashboard/documents.ts`, and
 * `apps/web/lib/hooks/dashboard/useDocuments.ts` must implement.
 *
 * @see specs/024-assets-docs-pages/plan.md → Phase 1 → contracts
 */

import type {
  FolderResource,
  FolderChildSummary,
  DocumentResource,
  DocumentListResponse,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';
import type {
  CreateFolderDto,
  UpdateFolderDto,
  FolderQueryDto,
  CreateDocumentDto,
  UpdateDocumentDto,
  DocumentQueryDto,
} from '@hrm/dto';
import type { UseQueryResult, UseMutationResult } from '@tanstack/react-query';

// ---------------------------------------------------------------------------
// Folder tree node — client-only shape produced by buildFolderTree(folders)
// ---------------------------------------------------------------------------

export interface FolderNode {
  id: string;
  name: string;
  parent_id: string | null;
  color: string;
  is_private: boolean;
  children: FolderNode[];
  childrenCount: number;
  documentsCount: number;
  /** Set when parent_id references a folder absent from the input list. */
  _orphan?: true;
}

export declare function buildFolderTree(
  folders: FolderResource[],
): FolderNode[];

// ---------------------------------------------------------------------------
// Filter state
// ---------------------------------------------------------------------------

export type DocumentListMode = 'active' | 'trash';

export interface DocumentFilterState {
  search?: string;
  folder_id?: string;
  assigned_to?: string;
  file_type?:
    | 'pdf'
    | 'doc'
    | 'docx'
    | 'xls'
    | 'xlsx'
    | 'ppt'
    | 'pptx'
    | 'jpg'
    | 'jpeg'
    | 'png'
    | 'zip';
  sort_by?: 'title' | 'created_at' | 'updated_at';
  sort_order?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
  /** Drives the M11 query: 'active' adds no flag; 'trash' adds `?deleted_only=true`. */
  mode?: DocumentListMode;
}

// ---------------------------------------------------------------------------
// Query key factories
// ---------------------------------------------------------------------------

export const foldersKeys = {
  all: ['folders'] as const,
  tree: () => [...foldersKeys.all, 'tree'] as const,
  list: () => [...foldersKeys.all, 'list'] as const,
  detail: (id: string) => [...foldersKeys.all, 'detail', id] as const,
} as const;

export const documentsKeys = {
  all: ['documents'] as const,
  list: (filters: DocumentFilterState) =>
    [...documentsKeys.all, 'list', filters] as const,
  detail: (id: string) => [...documentsKeys.all, 'detail', id] as const,
} as const;

// ---------------------------------------------------------------------------
// Folders — API client functions
// ---------------------------------------------------------------------------

/**
 * `include_descendants=true` is added to FolderQuerySchema in the M024 PR
 * (cross-module M11 edit, recorded in spec.md Session 2026-05-05 plan-time
 * follow-ups). Until that lands, the helper falls back to a recursive
 * client-side fetch internally; callers always receive a flat list.
 */
export declare function listFolders(
  query?: FolderQueryDto & { include_descendants?: boolean },
): Promise<FolderResource[]>;

export declare function getFolder(id: string): Promise<FolderResource>;

export declare function createFolder(
  data: CreateFolderDto,
): Promise<FolderResource>;

export declare function updateFolder(
  id: string,
  data: UpdateFolderDto,
): Promise<FolderResource>;

export declare function deleteFolder(id: string): Promise<void>;

// ---------------------------------------------------------------------------
// Documents — API client functions
// ---------------------------------------------------------------------------

/**
 * `mode: 'trash'` translates to `?deleted_only=true` (M11 cross-module edit
 * recorded in spec follow-ups). Until that lands, the helper falls back
 * internally to `?include_deleted=true` + client-side filter to `deleted_at !== null`;
 * pagination in the fallback path is approximate.
 */
export declare function listDocuments(
  filters: DocumentFilterState,
): Promise<PaginatedResponse<DocumentResource>>;

export declare function getDocument(id: string): Promise<DocumentResource>;

export declare function updateDocument(
  id: string,
  data: UpdateDocumentDto,
): Promise<DocumentResource>;

export declare function softDeleteDocument(id: string): Promise<void>;

export declare function restoreDocument(id: string): Promise<DocumentResource>;

/**
 * Returns an absolute URL for an `<a href download>` element. Same-origin
 * httpOnly cookies are sent automatically by the browser. No JS Blob is
 * allocated. See ratified Q5 in spec.md.
 */
export declare function getDownloadUrl(id: string): string;

// ---------------------------------------------------------------------------
// Multi-file upload with progress — XHR-based helper
// ---------------------------------------------------------------------------

export interface UploadProgress {
  fileName: string;
  total: number;
  transferred: number;
  status: 'queued' | 'uploading' | 'success' | 'failed';
  error?: string;
  documentId?: string;
}

/**
 * Posts a single FormData (one file + metadata) to `/admin/documents` via
 * XMLHttpRequest. XHR is used (not `fetch`) because `fetch` cannot report
 * upload progress events. Same-origin cookies are sent automatically.
 *
 * Resolves with the created `DocumentResource`. Rejects with an `ApiError`
 * shaped identically to `apiFetch` so error UI shares one code path.
 */
export declare function uploadWithProgress(
  url: string,
  formData: FormData,
  onProgress: (transferred: number, total: number) => void,
): Promise<DocumentResource>;

/**
 * High-level helper. Fires `uploadWithProgress` against `${API_BASE}/admin/documents`.
 * The metadata fields (title, description, folder_id, assigned_to, is_private)
 * must be appended to the FormData by the caller.
 */
export declare function uploadDocument(
  formData: FormData,
  onProgress: (transferred: number, total: number) => void,
): Promise<DocumentResource>;

// ---------------------------------------------------------------------------
// React Query hook signatures
// ---------------------------------------------------------------------------

/**
 * Eager full-tree fetch. Single call; tree built client-side via
 * `buildFolderTree(res)`. `staleTime` is 60_000 ms.
 */
export declare function useFolderTree(): UseQueryResult<FolderNode[]>;

/** Flat list — used by `CreateFolderDialog` parent picker. */
export declare function useFolders(): UseQueryResult<FolderResource[]>;

export declare function useFolder(id: string): UseQueryResult<FolderResource>;

export declare function useCreateFolder(): UseMutationResult<
  FolderResource,
  Error,
  CreateFolderDto
>;

export declare function useUpdateFolder(
  id: string,
): UseMutationResult<FolderResource, Error, UpdateFolderDto>;

export declare function useDeleteFolder(): UseMutationResult<
  void,
  Error,
  string
>;

export declare function useDocuments(
  filters: DocumentFilterState,
): UseQueryResult<PaginatedResponse<DocumentResource>>;

export declare function useDocument(
  id: string,
): UseQueryResult<DocumentResource>;

export declare function useUploadDocument(): UseMutationResult<
  DocumentResource,
  Error,
  { formData: FormData; onProgress: (t: number, total: number) => void }
>;

export declare function useUpdateDocument(
  id: string,
): UseMutationResult<DocumentResource, Error, UpdateDocumentDto>;

export declare function useSoftDeleteDocument(): UseMutationResult<
  void,
  Error,
  string
>;

export declare function useRestoreDocument(): UseMutationResult<
  DocumentResource,
  Error,
  string
>;

// ---------------------------------------------------------------------------
// Re-exports for ergonomic imports
// ---------------------------------------------------------------------------

export type {
  FolderResource,
  FolderChildSummary,
  DocumentResource,
  DocumentListResponse,
  PaginatedResponse,
  PaginationMeta,
  CreateFolderDto,
  UpdateFolderDto,
  FolderQueryDto,
  CreateDocumentDto,
  UpdateDocumentDto,
  DocumentQueryDto,
};
