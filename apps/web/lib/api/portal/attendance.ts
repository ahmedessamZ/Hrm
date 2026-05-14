import { apiFetch } from '@/lib/api/client';
import type {
  ApiResponse,
  AttendanceResource,
  AttendanceTodayResponse,
  AttendanceDurationResponse,
  EmployeeDashboardData,
  EmployeeMonthlyStatsResponse,
  PaginatedResponse,
} from '@hrm/types';

export function portalGetToday() {
  return apiFetch<ApiResponse<AttendanceTodayResponse>>('/employee/attendance/today');
}

export function portalCheckIn() {
  return apiFetch<ApiResponse<AttendanceTodayResponse>>('/employee/attendance/check-in', {
    method: 'POST',
  });
}

export function portalCheckOut() {
  return apiFetch<ApiResponse<AttendanceTodayResponse>>('/employee/attendance/check-out', {
    method: 'POST',
  });
}

export function portalGetDuration() {
  return apiFetch<ApiResponse<AttendanceDurationResponse>>('/employee/attendance/duration');
}

export function portalGetStats(month?: string) {
  const params = new URLSearchParams();
  if (month) params.set('month', month);
  const qs = params.toString();
  return apiFetch<ApiResponse<EmployeeMonthlyStatsResponse>>(
    `/employee/attendance/stats${qs ? `?${qs}` : ''}`,
  );
}

export function portalListAttendance(params?: {
  page?: number;
  per_page?: number;
  is_late?: boolean;
  date_from?: string;
  date_to?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.per_page) qs.set('per_page', String(params.per_page));
  if (params?.is_late !== undefined) qs.set('is_late', String(params.is_late));
  if (params?.date_from) qs.set('date_from', params.date_from);
  if (params?.date_to) qs.set('date_to', params.date_to);
  const query = qs.toString();
  return apiFetch<PaginatedResponse<AttendanceResource>>(
    `/employee/attendance${query ? `?${query}` : ''}`,
  );
}

export function portalGetDashboard() {
  return apiFetch<ApiResponse<EmployeeDashboardData>>('/employee/dashboard');
}

export function portalQrCheckIn(code: string) {
  return apiFetch<ApiResponse<{ attendance_id: string; check_in_time: string; late_minutes: number; is_late: boolean }>>(
    '/employee/attendance/qr-check-in',
    { method: 'POST', body: JSON.stringify({ code }) },
  );
}
