import { apiFetch } from '@/lib/api/client';
import type { ApiResponse, PaginatedResponse } from '@hrm/types';

export interface EmployeeDocumentResource {
  id: string;
  name: string;
  mime_type: string;
  size: number;
  folder: { id: string; name: string } | null;
  created_at: string;
}

export function portalListMyDocuments(params?: { page?: number; per_page?: number }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.per_page) qs.set('per_page', String(params.per_page));
  const query = qs.toString();
  return apiFetch<PaginatedResponse<EmployeeDocumentResource>>(
    `/employee/documents${query ? `?${query}` : ''}`,
  );
}

export function portalGetDocument(id: string) {
  return apiFetch<ApiResponse<EmployeeDocumentResource>>(`/employee/documents/${id}`);
}

export function portalGetDocumentDownloadUrl(id: string): string {
  const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';
  return `${base}/employee/documents/${id}/download`;
}
