import { notFound, redirect } from 'next/navigation';
import { ApiError } from '@/lib/api/client';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { WorkPlanForm } from '@/components/dashboard/attendance/WorkPlanForm';
import type { ApiResponse, WorkPlanDetail, WorkPlanResource } from '@hrm/types';

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
}

export default async function EditWorkPlanPage({ params }: PageProps) {
  const { locale, id } = await params;

  let plan: WorkPlanDetail;
  try {
    const res = await serverApiFetch<ApiResponse<WorkPlanDetail>>(
      `/admin/work-plans/${id}`,
      {},
      locale,
    );
    if (!res.data) notFound();
    plan = res.data;
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) redirect(`/${locale}/login`);
      // 403 on edit fetch → bounce to the list page. The list page itself
      // renders a forbidden state in place if the user lacks VIEW too —
      // no `?error=forbidden` param (that pattern loops; see work-plans/page.tsx).
      if (err.status === 403) redirect(`/${locale}/attendance/work-plans`);
      if (err.status === 404) notFound();
    }
    throw err;
  }

  const initialAssignedEmployeeIds = (plan.employees ?? [])
    .filter((e) => !e.effective_to)
    .map((e) => e.id);

  // WorkPlanResource type only — strip the detail fields the form doesn't need.
  const defaultPlan: WorkPlanResource = {
    id: plan.id,
    name: plan.name,
    start_time: plan.start_time,
    end_time: plan.end_time,
    working_days: plan.working_days,
    grace_period_minutes: plan.grace_period_minutes,
    permission_minutes: plan.permission_minutes,
    is_default: plan.is_default,
    is_active: plan.is_active,
    employees_count: plan.employees_count,
    created_at: plan.created_at,
    updated_at: plan.updated_at,
  };

  return (
    <WorkPlanForm
      defaultPlan={defaultPlan}
      initialAssignedEmployeeIds={initialAssignedEmployeeIds}
    />
  );
}
