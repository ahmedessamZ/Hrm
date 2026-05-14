import { ApiError, apiFetch, API_BASE } from '@/lib/api/client';
import type {
  ApiResponse,
  DocumentResource,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';
import type {
  UpdateDocumentDto,
} from '@hrm/dto';

export interface DocumentFilters {
  search?: string;
  folder_id?: string;
  assigned_to?: string;
  file_type?:
    | 'pdf' | 'doc' | 'docx' | 'xls' | 'xlsx'
    | 'ppt' | 'pptx' | 'jpg' | 'jpeg' | 'png' | 'zip';
  sort_by?: 'title' | 'created_at' | 'updated_at';
  sort_order?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
  /** Drives the M11 query: 'active' adds nothing; 'trash' adds `?deleted_only=true`. */
  mode?: 'active' | 'trash';
}

export async function listDocuments(
  filters: DocumentFilters,
): Promise<PaginatedResponse<DocumentResource>> {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.folder_id) params.set('folder_id', filters.folder_id);
  if (filters.assigned_to) params.set('assigned_to', filters.assigned_to);
  if (filters.file_type) params.set('file_type', filters.file_type);
  if (filters.sort_by) params.set('sort_by', filters.sort_by);
  if (filters.sort_order) params.set('sort_order', filters.sort_order);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.per_page) params.set('per_page', String(filters.per_page));
  if (filters.mode === 'trash') params.set('deleted_only', 'true');

  const res = await apiFetch<
    ApiResponse<DocumentResource[]> & { meta: PaginationMeta }
  >(`/admin/documents?${params}`);
  return { data: res.data ?? [], meta: res.meta! };
}

export async function getDocument(id: string): Promise<DocumentResource> {
  const res = await apiFetch<ApiResponse<DocumentResource>>(
    `/admin/documents/${id}`,
  );
  return res.data!;
}

export async function updateDocument(
  id: string,
  data: UpdateDocumentDto,
): Promise<DocumentResource> {
  const res = await apiFetch<ApiResponse<DocumentResource>>(
    `/admin/documents/${id}`,
    {
      method: 'PATCH',
      body: JSON.stringify(data),
    },
  );
  return res.data!;
}

export async function softDeleteDocument(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/documents/${id}`, {
    method: 'DELETE',
  });
}

export async function restoreDocument(id: string): Promise<DocumentResource> {
  const res = await apiFetch<ApiResponse<DocumentResource>>(
    `/admin/documents/${id}/restore`,
    { method: 'POST' },
  );
  return res.data!;
}

/**
 * Returns the absolute URL for an `<a href download>` element. Same-origin
 * httpOnly cookies are sent automatically by the browser. No JS Blob is
 * allocated — the file streams directly from the M11 endpoint with
 * `Content-Disposition: attachment` per ratified Q5.
 */
export function getDownloadUrl(id: string): string {
  return `${API_BASE}/admin/documents/${id}/download`;
}

/**
 * XHR-based upload helper. `fetch` cannot expose upload progress events
 * portably; XHR is the canonical browser path. Same-origin cookies are sent
 * automatically by the browser.
 *
 * @param onProgress fires with `(transferred, total)` byte counts.
 * @returns the created `DocumentResource` from the API envelope.
 */
export function uploadWithProgress(
  url: string,
  formData: FormData,
  onProgress: (transferred: number, total: number) => void,
): Promise<DocumentResource> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.responseType = 'json';
    xhr.withCredentials = true;
    if (typeof document !== 'undefined') {
      const lang = document.documentElement.lang || 'en';
      xhr.setRequestHeader('Accept-Language', lang);
    }

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress(e.loaded, e.total);
      }
    };

    xhr.onload = () => {
      const body = (xhr.response ?? {}) as ApiResponse<DocumentResource> & {
        message?: string;
        errors?: Record<string, string[]>;
      };
      if (xhr.status >= 200 && xhr.status < 300 && body.data) {
        resolve(body.data);
      } else {
        reject(
          new ApiError(
            xhr.status,
            body.message ?? 'Upload failed',
            body.errors,
          ),
        );
      }
    };

    xhr.onerror = () => {
      reject(new ApiError(0, 'Network error during upload'));
    };

    xhr.send(formData);
  });
}

/**
 * High-level wrapper for the Document upload endpoint. Posts to
 * `${API_BASE}/admin/documents` via XHR and surfaces per-file progress.
 */
export function uploadDocument(
  formData: FormData,
  onProgress: (transferred: number, total: number) => void,
): Promise<DocumentResource> {
  return uploadWithProgress(
    `${API_BASE}/admin/documents`,
    formData,
    onProgress,
  );
}
