import type { WorkPlan } from '@prisma/client';
import type { WorkPlanResource, WorkingDay } from '@hrm/types';

export type WorkPlanWithCount = WorkPlan & {
  _count?: { employeeWorkPlans: number };
};

function timeToHm(t: Date | string): string {
  if (typeof t === 'string') return t.slice(0, 5);
  const h = String(t.getUTCHours()).padStart(2, '0');
  const m = String(t.getUTCMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function toWorkPlanResource(row: WorkPlanWithCount): WorkPlanResource {
  return {
    id: row.id,
    name: row.name,
    start_time: timeToHm(row.startTime),
    end_time: timeToHm(row.endTime),
    working_days: (row.workingDays as unknown as WorkingDay[]) ?? [],
    grace_period_minutes: row.gracePeriodMinutes,
    permission_minutes: row.permissionMinutes,
    is_default: row.isDefault,
    is_active: row.isActive,
    employees_count: row._count?.employeeWorkPlans ?? 0,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}
