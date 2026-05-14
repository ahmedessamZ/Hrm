import { apiFetch } from '@/lib/api/client';
import type {
  ApiResponse,
  PositionResource,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';
import type { CreatePositionDto, UpdatePositionDto, PositionQueryDto } from '@hrm/dto';

export async function listPositions(
  filters: Partial<PositionQueryDto> = {}
): Promise<PaginatedResponse<PositionResource>> {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.department_id) params.set('department_id', filters.department_id);
  if (filters.is_active !== undefined && filters.is_active !== null)
    params.set('is_active', String(filters.is_active));
  if (filters.sort_by) params.set('sort_by', filters.sort_by);
  if (filters.sort_order) params.set('sort_order', filters.sort_order);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.per_page) params.set('per_page', String(filters.per_page));

  const res = await apiFetch<ApiResponse<PositionResource[]> & { meta: PaginationMeta }>(
    `/admin/positions?${params}`
  );
  return { data: res.data ?? [], meta: res.meta! };
}

export async function getPosition(id: string): Promise<PositionResource> {
  const res = await apiFetch<ApiResponse<PositionResource>>(`/admin/positions/${id}`);
  return res.data!;
}

export async function createPosition(
  data: CreatePositionDto
): Promise<{ data: PositionResource; message: string }> {
  const res = await apiFetch<ApiResponse<PositionResource>>('/admin/positions', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return { data: res.data!, message: res.message };
}

export async function updatePosition(
  id: string,
  data: UpdatePositionDto
): Promise<{ data: PositionResource; message: string }> {
  const res = await apiFetch<ApiResponse<PositionResource>>(`/admin/positions/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return { data: res.data!, message: res.message };
}

export async function deletePosition(id: string): Promise<{ message: string }> {
  const res = await apiFetch<ApiResponse<null>>(`/admin/positions/${id}`, { method: 'DELETE' });
  return { message: res.message };
}
