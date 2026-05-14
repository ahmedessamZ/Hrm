import { apiFetch } from '@/lib/api/client';
import type {
  ApiResponse,
  DepartmentListItem,
  DepartmentResource,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';
import type { CreateDepartmentDto, UpdateDepartmentDto, DepartmentQueryDto } from '@hrm/dto';

export type DepartmentRow = DepartmentListItem & { children_count: number };

export async function listDepartments(
  filters: Partial<DepartmentQueryDto> = {}
): Promise<PaginatedResponse<DepartmentRow>> {
  const params = new URLSearchParams();
  params.set('include_children', 'true');
  if (filters.search) params.set('search', filters.search);
  if (filters.parent_id) params.set('parent_id', filters.parent_id);
  if (filters.is_active !== undefined && filters.is_active !== null)
    params.set('is_active', String(filters.is_active));
  if (filters.sort_by) params.set('sort_by', filters.sort_by);
  if (filters.sort_order) params.set('sort_order', filters.sort_order);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.per_page) params.set('per_page', String(filters.per_page));

  const res = await apiFetch<ApiResponse<DepartmentResource[]> & { meta: PaginationMeta }>(
    `/admin/departments?${params}`
  );
  const rows: DepartmentRow[] = (res.data ?? []).map((item) => ({
    ...item,
    children_count: item.children?.length ?? 0,
  }));
  return { data: rows, meta: res.meta! };
}

export async function getDepartment(id: string): Promise<DepartmentRow> {
  const params = new URLSearchParams();
  params.set('include_children', 'true');
  const res = await apiFetch<ApiResponse<DepartmentResource>>(`/admin/departments/${id}?${params}`);
  const item = res.data!;
  return { ...item, children_count: item.children?.length ?? 0 };
}

export async function createDepartment(
  data: CreateDepartmentDto
): Promise<{ data: DepartmentResource; message: string }> {
  const res = await apiFetch<ApiResponse<DepartmentResource>>('/admin/departments', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return { data: res.data!, message: res.message };
}

export async function updateDepartment(
  id: string,
  data: UpdateDepartmentDto
): Promise<{ data: DepartmentResource; message: string }> {
  const res = await apiFetch<ApiResponse<DepartmentResource>>(`/admin/departments/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return { data: res.data!, message: res.message };
}

export async function deleteDepartment(id: string): Promise<{ message: string }> {
  const res = await apiFetch<ApiResponse<null>>(`/admin/departments/${id}`, { method: 'DELETE' });
  return { message: res.message };
}
