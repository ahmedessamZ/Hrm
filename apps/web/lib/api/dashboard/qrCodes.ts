import { apiFetch } from '@/lib/api/client';
import type { ApiResponse, PaginatedResponse, QrCodeResource } from '@hrm/types';

export interface GenerateQrCodePayload {
  expires_in_hours?: number;
}

export function listQrCodes(params?: { page?: number; per_page?: number }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.per_page) qs.set('per_page', String(params.per_page));
  const query = qs.toString();
  return apiFetch<PaginatedResponse<QrCodeResource>>(
    `/admin/qr-codes${query ? `?${query}` : ''}`,
  );
}

export function generateQrCode(payload: GenerateQrCodePayload) {
  return apiFetch<ApiResponse<QrCodeResource>>('/admin/qr-codes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deactivateQrCode(id: string) {
  return apiFetch<ApiResponse<QrCodeResource>>(`/admin/qr-codes/${id}/deactivate`, {
    method: 'PATCH',
  });
}
