export interface VacationTypeResource {
  id: string;
  name: string;
  balance: number;
  max_days_per_month: number | null;
  max_days_per_week: number | null;
  unlock_after_months: number;
  notice_days: number;
  is_paid: boolean;
  requires_manager_approval: boolean;
  requires_hr_approval: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
