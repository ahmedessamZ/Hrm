export interface AttendanceTypeResource {
  id: string;
  name: string;
  description: string | null;
  has_limit: boolean;
  max_hours_per_month: number | null;
  max_requests_per_month: number | null;
  max_hours_per_request: number | null;
  requires_approval: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AttendanceTypeUsageResource extends AttendanceTypeResource {
  monthly_requests_used: number;
  monthly_hours_used: number;
}
