import { apiFetch } from '@/lib/api/client';
import type {
  ApiResponse,
  AdminListItem,
  RequestListItem,
  RequestResource,
  VacationTypeResource,
  AttendanceTypeResource,
  PaginationMeta,
} from '@hrm/types';
import type { CreateVacationTypeDto, UpdateVacationTypeDto, CreateAttendanceTypeDto, UpdateAttendanceTypeDto } from '@hrm/dto';

export type RequestFilters = {
  status?: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'escalated';
  type?: 'vacation' | 'attendance';
  employee_id?: string;
  date_from?: string;
  date_to?: string;
  sort_by?: 'created_at' | 'start_date' | 'status';
  sort_order?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
};

export type RequestsPage = { data: RequestListItem[]; meta: PaginationMeta };

// ── Requests ──────────────────────────────────────────────────────────────

export async function listRequests(filters: RequestFilters = {}): Promise<RequestsPage> {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.type) params.set('type', filters.type);
  if (filters.employee_id) params.set('employee_id', filters.employee_id);
  if (filters.date_from) params.set('date_from', filters.date_from);
  if (filters.date_to) params.set('date_to', filters.date_to);
  if (filters.sort_by) params.set('sort_by', filters.sort_by);
  if (filters.sort_order) params.set('sort_order', filters.sort_order);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.per_page) params.set('per_page', String(filters.per_page));

  const res = await apiFetch<ApiResponse<RequestListItem[]> & { meta: PaginationMeta }>(
    `/admin/requests?${params}`
  );
  return { data: res.data ?? [], meta: res.meta! };
}

export async function getRequest(id: string): Promise<RequestResource> {
  const res = await apiFetch<ApiResponse<RequestResource>>(`/admin/requests/${id}`);
  return res.data!;
}

export async function approveRequest(id: string, notes?: string): Promise<RequestResource> {
  const res = await apiFetch<ApiResponse<RequestResource>>(`/admin/requests/${id}/approve`, {
    method: 'PUT',
    body: JSON.stringify({ notes }),
  });
  return res.data!;
}

export async function rejectRequest(id: string, rejection_reason: string): Promise<RequestResource> {
  const res = await apiFetch<ApiResponse<RequestResource>>(`/admin/requests/${id}/reject`, {
    method: 'PUT',
    body: JSON.stringify({ rejection_reason }),
  });
  return res.data!;
}

export async function escalateRequest(id: string, escalated_to: string): Promise<RequestResource> {
  const res = await apiFetch<ApiResponse<RequestResource>>(`/admin/requests/${id}/escalate`, {
    method: 'PUT',
    body: JSON.stringify({ escalated_to }),
  });
  return res.data!;
}

// ── Admins (for escalation combobox) ──────────────────────────────────────

export async function listAdmins(): Promise<AdminListItem[]> {
  const res = await apiFetch<ApiResponse<AdminListItem[]>>('/auth/admin/admins');
  return res.data ?? [];
}

// ── Vacation Types ─────────────────────────────────────────────────────────

export async function listVacationTypes(): Promise<VacationTypeResource[]> {
  const res = await apiFetch<ApiResponse<VacationTypeResource[]>>('/admin/vacation-types');
  return res.data ?? [];
}

export async function createVacationType(data: CreateVacationTypeDto): Promise<VacationTypeResource> {
  const res = await apiFetch<ApiResponse<VacationTypeResource>>('/admin/vacation-types', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data!;
}

export async function updateVacationType(id: string, data: UpdateVacationTypeDto): Promise<VacationTypeResource> {
  const res = await apiFetch<ApiResponse<VacationTypeResource>>(`/admin/vacation-types/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return res.data!;
}

export async function deleteVacationType(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/vacation-types/${id}`, { method: 'DELETE' });
}

// ── Attendance Types ───────────────────────────────────────────────────────

export async function listAttendanceTypes(): Promise<AttendanceTypeResource[]> {
  const res = await apiFetch<ApiResponse<AttendanceTypeResource[]>>('/admin/attendance-types');
  return res.data ?? [];
}

export async function createAttendanceType(data: CreateAttendanceTypeDto): Promise<AttendanceTypeResource> {
  const res = await apiFetch<ApiResponse<AttendanceTypeResource>>('/admin/attendance-types', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.data!;
}

export async function updateAttendanceType(id: string, data: UpdateAttendanceTypeDto): Promise<AttendanceTypeResource> {
  const res = await apiFetch<ApiResponse<AttendanceTypeResource>>(`/admin/attendance-types/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  return res.data!;
}

export async function deleteAttendanceType(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/attendance-types/${id}`, { method: 'DELETE' });
}
