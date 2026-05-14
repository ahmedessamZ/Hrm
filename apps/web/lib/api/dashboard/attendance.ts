import { apiFetch } from '@/lib/api/client';
import type {
  AttendanceResource,
  AdminAttendanceStatsResponse,
  ApiResponse,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';
import type {
  CreateAttendanceDto,
  UpdateAttendanceDto,
} from '@hrm/dto';

// ─── Filter / query state ─────────────────────────────────────────────────

export type AttendanceFilterState = {
  date_from: string;            // YYYY-MM-DD
  date_to: string;              // YYYY-MM-DD
  employee_id: string | null;
  department_id: string | null;
  page: number;
  per_page: number;             // 10 | 20 | 50
  sort_by: 'date' | 'created_at';
  sort_order: 'asc' | 'desc';
};

// ─── Query-key factory ────────────────────────────────────────────────────

export const attendanceKeys = {
  all: ['attendance'] as const,
  list: (filters: AttendanceFilterState) =>
    ['attendance', 'list', filters] as const,
  stats: () => ['attendance', 'stats'] as const,
  byEmployeeAndDate: (employee_id: string, date: string) =>
    ['attendance', 'lookup', employee_id, date] as const,
};

// ─── API functions ────────────────────────────────────────────────────────

/** GET /admin/attendance — paginated list. */
export async function listAttendance(
  filters: AttendanceFilterState,
  locale?: string,
): Promise<PaginatedResponse<AttendanceResource>> {
  const params = new URLSearchParams();
  params.set('date_from', filters.date_from);
  params.set('date_to', filters.date_to);
  if (filters.employee_id) params.set('employee_id', filters.employee_id);
  if (filters.department_id) params.set('department_id', filters.department_id);
  params.set('sort_by', filters.sort_by);
  params.set('sort_order', filters.sort_order);
  params.set('page', String(filters.page));
  params.set('per_page', String(filters.per_page));

  const res = await apiFetch<ApiResponse<AttendanceResource[]> & { meta: PaginationMeta }>(
    `/admin/attendance?${params}`,
    {},
    locale,
  );
  return { data: res.data ?? [], meta: res.meta! };
}

/** GET /admin/attendance/stats — today-only snapshot. */
export async function getAttendanceStats(
  locale?: string,
): Promise<AdminAttendanceStatsResponse> {
  const res = await apiFetch<ApiResponse<AdminAttendanceStatsResponse>>(
    '/admin/attendance/stats',
    {},
    locale,
  );
  return res.data!;
}

/**
 * GET /admin/attendance with employee_id + date filters.
 * Used by the 409 → edit-pivot flow in AttendanceFormDialog.
 */
export async function getAttendanceByEmployeeAndDate(
  employee_id: string,
  date: string,
): Promise<AttendanceResource | null> {
  const params = new URLSearchParams();
  params.set('employee_id', employee_id);
  params.set('date_from', date);
  params.set('date_to', date);
  params.set('per_page', '1');

  const res = await apiFetch<ApiResponse<AttendanceResource[]> & { meta: PaginationMeta }>(
    `/admin/attendance?${params}`,
  );
  return res.data && res.data.length > 0 ? res.data[0]! : null;
}

/** POST /admin/attendance — manual entry. May throw 409 ApiError. */
export async function createAttendance(
  payload: CreateAttendanceDto,
): Promise<AttendanceResource> {
  const res = await apiFetch<ApiResponse<AttendanceResource>>('/admin/attendance', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data!;
}

/** PUT /admin/attendance/:id — update. */
export async function updateAttendance(
  id: string,
  payload: UpdateAttendanceDto,
): Promise<AttendanceResource> {
  const res = await apiFetch<ApiResponse<AttendanceResource>>(`/admin/attendance/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return res.data!;
}

/** DELETE /admin/attendance/:id */
export async function deleteAttendance(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/attendance/${id}`, { method: 'DELETE' });
}
