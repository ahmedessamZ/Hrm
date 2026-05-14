import { apiFetch } from '@/lib/api/client';
import type {
  WorkPlanResource,
  WorkPlanDetail,
  ApiResponse,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';
import type {
  CreateWorkPlanDto,
  UpdateWorkPlanDto,
  AssignWorkPlanDto,
  WorkPlanQueryDto,
} from '@hrm/dto';

// Re-export for backward compatibility with existing app imports.
export type { WorkPlanDetail, WorkPlanDetailEmployee } from '@hrm/types';

// ─── Query-key factory ────────────────────────────────────────────────────

export const workPlansKeys = {
  all: ['work-plans'] as const,
  list: (query: Partial<WorkPlanQueryDto>) =>
    ['work-plans', 'list', query] as const,
  detail: (id: string) => ['work-plans', 'detail', id] as const,
};

// ─── API functions ────────────────────────────────────────────────────────

export async function listWorkPlans(
  query: Partial<WorkPlanQueryDto>,
  locale?: string,
): Promise<PaginatedResponse<WorkPlanResource>> {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.is_active !== undefined) params.set('is_active', String(query.is_active));
  if (query.sort_by) params.set('sort_by', query.sort_by);
  if (query.sort_order) params.set('sort_order', query.sort_order);
  if (query.page) params.set('page', String(query.page));
  if (query.per_page) params.set('per_page', String(query.per_page));

  const res = await apiFetch<ApiResponse<WorkPlanResource[]> & { meta: PaginationMeta }>(
    `/admin/work-plans?${params}`,
    {},
    locale,
  );
  return { data: res.data ?? [], meta: res.meta! };
}

export async function getWorkPlan(id: string, locale?: string): Promise<WorkPlanDetail> {
  const res = await apiFetch<ApiResponse<WorkPlanDetail>>(
    `/admin/work-plans/${id}`,
    {},
    locale,
  );
  return res.data!;
}

export async function createWorkPlan(
  payload: CreateWorkPlanDto,
): Promise<WorkPlanResource> {
  const res = await apiFetch<ApiResponse<WorkPlanResource>>('/admin/work-plans', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data!;
}

export async function updateWorkPlan(
  id: string,
  payload: UpdateWorkPlanDto,
): Promise<WorkPlanResource> {
  const res = await apiFetch<ApiResponse<WorkPlanResource>>(`/admin/work-plans/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return res.data!;
}

export async function deleteWorkPlan(id: string): Promise<{ id: string }> {
  const res = await apiFetch<ApiResponse<{ id: string }>>(
    `/admin/work-plans/${id}`,
    { method: 'DELETE' },
  );
  return res.data!;
}

export async function assignEmployees(
  id: string,
  payload: AssignWorkPlanDto,
): Promise<{ assigned_count: number; ended_count: number }> {
  const res = await apiFetch<ApiResponse<{ assigned_count: number; ended_count: number }>>(
    `/admin/work-plans/${id}/assign`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return res.data!;
}
