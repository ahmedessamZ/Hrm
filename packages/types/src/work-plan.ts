// M06 — Work Plan response shapes

export type WorkingDay =
  | 'sunday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday';

export const WORKING_DAYS: readonly WorkingDay[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

export interface WorkPlanResource {
  id: string;
  name: string;
  start_time: string;  // 'HH:mm'
  end_time: string;    // 'HH:mm'
  working_days: WorkingDay[];
  grace_period_minutes: number;
  permission_minutes: number;
  is_default: boolean;
  is_active: boolean;
  employees_count: number; // current active employee_work_plans rows
  created_at: string;      // ISO
  updated_at: string;
}

// Returned by `GET /admin/work-plans/:id` — list endpoint omits `employees`.
export interface WorkPlanDetailEmployee {
  id: string;
  name: string;
  employee_id: string;
  effective_from: string; // 'YYYY-MM-DD'
  effective_to: string | null;
}

export type WorkPlanDetail = WorkPlanResource & {
  employees?: WorkPlanDetailEmployee[];
};
