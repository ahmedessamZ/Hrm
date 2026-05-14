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
