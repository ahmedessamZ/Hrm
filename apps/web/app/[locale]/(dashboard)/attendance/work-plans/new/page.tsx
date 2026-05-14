import { WorkPlanForm } from '@/components/dashboard/attendance/WorkPlanForm';

/**
 * Auth is enforced by the middleware (cookie check) plus `apiFetch`'s 401
 * auto-refresh / login redirect. The submit `useCreateWorkPlan` mutation will
 * 403 / 401 if the user lacks `work-plans.create`, surfacing via the toast
 * pipeline. No server-side `/auth/me` ping needed.
 */
export default function NewWorkPlanPage() {
  return <WorkPlanForm />;
}
