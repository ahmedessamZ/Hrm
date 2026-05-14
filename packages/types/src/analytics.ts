// M15 — Analytics API shared types

export interface UpcomingBirthdayItem {
  id: string;
  name: string;
  employee_id: string;
  date_of_birth: string;
  days_until: number;
}

export interface AdminOverviewData {
  headcount: number;
  is_working_day: boolean;
  active_today: number;
  absent_today: number;
  pending_requests: number;
  open_positions: number;
  upcoming_birthdays: UpcomingBirthdayItem[];
  attendance_rate_this_month: number;
}

export interface TodayAttendance {
  is_checked_in: boolean;
  check_in_time: string | null;
  check_out_time: string | null;
  duration_minutes: number | null;
}

export interface NextHoliday {
  id: string;
  name: string;
  date: string;
  days_until: number;
}

export interface UpcomingBirthday {
  date_of_birth: string;
  days_until: number;
}

export interface BalanceSummaryItem {
  leave_type: string;
  total: number;
  used: number;
  pending: number;
  available: number;
}

export interface EmployeeDashboardData {
  today_attendance: TodayAttendance;
  pending_requests_count: number;
  next_holiday: NextHoliday | null;
  upcoming_birthday: UpcomingBirthday | null;
  unread_notifications: number;
  balance_summary: BalanceSummaryItem[];
}
