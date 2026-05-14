import { apiFetch } from '@/lib/api/client';
import type {
  ApiResponse,
  VacationTypeResource,
  AttendanceTypeUsageResource,
  PaginatedResponse,
} from '@hrm/types';
import type { CreateLeaveRequestDto } from '@hrm/dto';

// Inline request shapes (not yet in @hrm/types)
export interface RequestListItem {
  id: string;
  type: 'vacation' | 'attendance';
  vacation_type_id: string | null;
  attendance_type_id: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'escalated';
  current_stage: string | null;
  reason: string;
  start_date: string | null;
  end_date: string | null;
  request_date: string | null;
  total_days: number | null;
  hours: number | null;
  created_at: string;
}

export interface RequestDetailItem extends RequestListItem {
  vacation_type_name: string | null;
  attendance_type_name: string | null;
  start_time: string | null;
  end_time: string | null;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  attachment_url: string | null;
}

export interface BalanceResource {
  vacation_type_id: string;
  vacation_type_name: string;
  year: number;
  total: number;
  used: number;
  pending: number;
  available: number;
  unlocked: boolean;
}

export function portalListRequests(params?: {
  status?: string;
  type?: string;
  page?: number;
  per_page?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.type) qs.set('type', params.type);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.per_page) qs.set('per_page', String(params.per_page));
  const query = qs.toString();
  return apiFetch<PaginatedResponse<RequestListItem>>(
    `/employee/requests${query ? `?${query}` : ''}`,
  );
}

export function portalGetRequest(id: string) {
  return apiFetch<ApiResponse<RequestDetailItem>>(`/employee/requests/${id}`);
}

export function portalCreateRequest(dto: CreateLeaveRequestDto, files?: File[]) {
  const form = new FormData();
  form.append('type', dto.type);
  form.append('reason', dto.reason);

  if (dto.type === 'vacation') {
    form.append('vacation_type_id', dto.vacation_type_id);
    form.append('start_date', dto.start_date);
    form.append('end_date', dto.end_date);
  } else {
    form.append('attendance_type_id', dto.attendance_type_id);
    form.append('request_date', dto.request_date);
    form.append('start_time', dto.start_time);
    form.append('end_time', dto.end_time);
  }

  files?.forEach((f) => form.append('attachments', f));

  return apiFetch<ApiResponse<RequestListItem>>('/employee/requests', {
    method: 'POST',
    body: form,
  });
}

export function portalCancelRequest(id: string) {
  return apiFetch<ApiResponse<RequestListItem>>(`/employee/requests/${id}/cancel`, {
    method: 'PUT',
    body: JSON.stringify({}),
  });
}

export function portalGetBalance(year?: number) {
  const qs = year ? `?year=${year}` : '';
  return apiFetch<ApiResponse<BalanceResource[]>>(`/employee/balance${qs}`);
}

export function portalListVacationTypes() {
  return apiFetch<ApiResponse<VacationTypeResource[]>>('/employee/vacation-types');
}

export function portalListAttendanceTypes() {
  return apiFetch<ApiResponse<AttendanceTypeUsageResource[]>>('/employee/attendance-types');
}
