import { apiFetch } from '@/lib/api/client';
import type {
  AdminAssetResource,
  ApiResponse,
  PaginatedResponse,
  PaginationMeta,
  AssetStatus,
  AssetCondition,
} from '@hrm/types';
import type {
  CreateAssetDto,
  UpdateAssetDto,
  AssignAssetDto,
} from '@hrm/dto';

export interface AssetFilters {
  search?: string;
  category?: string;
  status?: AssetStatus;
  condition?: AssetCondition;
  assigned_to?: string;
  sort_by?: 'name' | 'category' | 'status' | 'purchase_date' | 'created_at';
  sort_order?: 'asc' | 'desc';
  page?: number;
  /**
   * M10 uses `limit` (not `per_page`) — see `QueryAssetSchema`.
   */
  limit?: number;
}

export async function listAssets(
  filters: AssetFilters,
): Promise<PaginatedResponse<AdminAssetResource>> {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.category) params.set('category', filters.category);
  if (filters.status) params.set('status', filters.status);
  if (filters.condition) params.set('condition', filters.condition);
  if (filters.assigned_to) params.set('assigned_to', filters.assigned_to);
  if (filters.sort_by) params.set('sort_by', filters.sort_by);
  if (filters.sort_order) params.set('sort_order', filters.sort_order);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));

  const res = await apiFetch<
    ApiResponse<AdminAssetResource[]> & { meta: PaginationMeta }
  >(`/admin/assets?${params}`);
  return { data: res.data ?? [], meta: res.meta! };
}

export async function getAsset(id: string): Promise<AdminAssetResource> {
  const res = await apiFetch<ApiResponse<AdminAssetResource>>(
    `/admin/assets/${id}`,
  );
  return res.data!;
}

export async function createAsset(
  data: CreateAssetDto,
): Promise<AdminAssetResource> {
  const res = await apiFetch<ApiResponse<AdminAssetResource>>(
    '/admin/assets',
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  );
  return res.data!;
}

export async function updateAsset(
  id: string,
  data: UpdateAssetDto,
): Promise<AdminAssetResource> {
  const res = await apiFetch<ApiResponse<AdminAssetResource>>(
    `/admin/assets/${id}`,
    {
      method: 'PATCH',
      body: JSON.stringify(data),
    },
  );
  return res.data!;
}

export async function deleteAsset(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/assets/${id}`, {
    method: 'DELETE',
  });
}

export async function assignAsset(
  id: string,
  data: AssignAssetDto,
): Promise<AdminAssetResource> {
  const res = await apiFetch<ApiResponse<AdminAssetResource>>(
    `/admin/assets/${id}/assign`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  );
  return res.data!;
}

export async function returnAsset(id: string): Promise<AdminAssetResource> {
  const res = await apiFetch<ApiResponse<AdminAssetResource>>(
    `/admin/assets/${id}/return`,
    {
      method: 'POST',
    },
  );
  return res.data!;
}
