import { apiFetch, API_BASE } from '@/lib/api/client';
import type {
  ApiResponse,
  EmployeeResource,
  EmployeeListResource,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';
import type { CreateEmployeeDto, UpdateEmployeeDto, EmployeeQueryDto } from '@hrm/dto';

export async function listEmployees(
  filters: Partial<EmployeeQueryDto>
): Promise<PaginatedResponse<EmployeeListResource>> {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.department_id) params.set('department_id', filters.department_id);
  if (filters.status) params.set('status', filters.status);
  if (filters.level) params.set('level', filters.level);
  if (filters.sort_by) params.set('sort_by', filters.sort_by);
  if (filters.sort_order) params.set('sort_order', filters.sort_order);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.per_page) params.set('per_page', String(filters.per_page));

  const res = await apiFetch<ApiResponse<EmployeeListResource[]> & { meta: PaginationMeta }>(
    `/admin/employees?${params}`
  );
  return { data: res.data ?? [], meta: res.meta! };
}

export async function getEmployee(id: string): Promise<EmployeeResource> {
  const res = await apiFetch<ApiResponse<EmployeeResource>>(`/admin/employees/${id}`);
  return res.data!;
}

export async function createEmployee(data: CreateEmployeeDto): Promise<EmployeeResource> {
  const res = await apiFetch<ApiResponse<EmployeeResource>>('/admin/employees', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data!;
}

export async function updateEmployee(id: string, data: UpdateEmployeeDto): Promise<EmployeeResource> {
  const res = await apiFetch<ApiResponse<EmployeeResource>>(`/admin/employees/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return res.data!;
}

export async function deleteEmployee(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/employees/${id}`, { method: 'DELETE' });
}

export async function uploadAvatar(id: string, file: File): Promise<EmployeeResource> {
  const formData = new FormData();
  formData.append('avatar', file);
  const res = await apiFetch<ApiResponse<EmployeeResource>>(`/admin/employees/${id}/avatar`, {
    method: 'POST',
    body: formData,
  });
  return res.data!;
}

export async function importEmployees(
  file: File
): Promise<{ imported: number; failed: number; errors: { row: number; message: string }[] }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await apiFetch<ApiResponse<{ imported: number; failed: number; errors: { row: number; message: string }[] }>>(
    '/admin/employees/import',
    { method: 'POST', body: formData }
  );
  return res.data!;
}

export function downloadImportTemplate(): string {
  // Browser sends httpOnly cookie automatically for same-origin requests
  return `${API_BASE}/admin/employees/import/template`;
}

export async function listDepartments(): Promise<{ id: string; name: string }[]> {
  const res = await apiFetch<ApiResponse<{ id: string; name: string }[]>>(
    '/admin/departments?per_page=100'
  );
  return res.data ?? [];
}

export async function listPositions(): Promise<{ id: string; name: string }[]> {
  const res = await apiFetch<ApiResponse<{ id: string; name: string }[]>>(
    '/admin/positions?per_page=100'
  );
  return res.data ?? [];
}

export async function listEmployeesSelect(): Promise<{ id: string; name: string; employee_id: string; avatar_url: string | null }[]> {
  const res = await apiFetch<ApiResponse<{ id: string; name: string; employee_id: string; avatar_url: string | null }[]>>(
    '/admin/employees/active'
  );
  return res.data ?? [];
}
