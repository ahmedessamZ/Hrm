// M06 — Attendance response shapes

export interface AttendanceEmployeeRef {
  id: string;
  name: string;
  employee_id: string; // human-readable code, e.g. 'EMP-0001'
  avatar_url: string | null;
  department: { id: string; name: string } | null;
}

export interface AttendanceResource {
  id: string;
  employee: AttendanceEmployeeRef;
  date: string;                 // 'YYYY-MM-DD'
  check_in_time: string | null; // ISO timestamp (deployment TZ)
  check_out_time: string | null;
  working_hours: number | null;
  missing_hours: number | null;
  late_minutes: number;
  is_late: boolean;             // derived: late_minutes > 0
  is_manual: boolean;
  notes: string | null;
  created_at: string;
}

export interface AttendanceTodayResponse {
  is_checked_in: boolean;
  check_in_time: string | null; // 'HH:mm:ss'
  check_out_time: string | null;
  late_minutes: number;
  is_late: boolean;
  working_hours: number | null;
  missing_hours: number | null;
}

export interface AttendanceDurationResponse {
  is_checked_in: boolean;
  check_in_time: string | null; // 'HH:mm:ss'
  duration_minutes: number;
  formatted: string;            // 'Xh Ym'
}

export interface EmployeeMonthlyStatsResponse {
  month: string;                // 'YYYY-MM'
  total_working_hours: number;
  expected_working_hours: number;
  missing_hours: number;
  total_late_minutes: number;
  late_days_count: number;
  present_days_count: number;
  absent_days_count: number;
}

export interface AdminAttendanceStatsResponse {
  checked_in_today: number;
  total_active_employees: number;
  absent_today: number;
  average_hours_today: number;
  late_today: number;
}

export interface CheckInResponse {
  attendance_id: string;
  check_in_time: string;        // 'HH:mm:ss'
  late_minutes: number;
  is_late: boolean;
}

export interface CheckOutResponse {
  attendance_id: string;
  check_in_time: string;        // 'HH:mm:ss'
  check_out_time: string;
  working_hours: number;
  missing_hours: number;
  late_minutes: number;
}
