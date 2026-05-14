import { apiFetch } from '@/lib/api/client';
import type { PaginatedResponse } from '@hrm/types';

export interface EmployeeAssetResource {
  id: string;
  name: string;
  asset_id: string;
  category: string | null;
  condition: string;
  serial_number: string | null;
  notes: string | null;
  assigned_at: string;
}

export function portalListMyAssets(params?: { page?: number; per_page?: number }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.per_page) qs.set('per_page', String(params.per_page));
  const query = qs.toString();
  return apiFetch<PaginatedResponse<EmployeeAssetResource>>(
    `/employee/assets${query ? `?${query}` : ''}`,
  );
}
