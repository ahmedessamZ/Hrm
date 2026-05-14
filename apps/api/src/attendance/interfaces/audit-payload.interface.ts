// JSONB snapshot shape stored in attendance_audits.before_json / after_json.
// Mirrors the `attendances` row in snake_case.

export interface AttendanceSnapshot {
  id: string;
  employee_id: string;
  work_plan_id: string | null;
  date: string;                 // YYYY-MM-DD
  check_in_time: string | null; // ISO timestamp
  check_out_time: string | null;
  working_hours: number | null;
  missing_hours: number | null;
  late_minutes: number;
  is_manual: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}
