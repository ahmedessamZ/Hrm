/**
 * Phase 1 contract — frontend signatures for work-plan API client + hooks.
 *
 * Spec: specs/021-attendance-pages/spec.md
 * Plan: specs/021-attendance-pages/plan.md
 *
 * Implementations live in:
 *   - apps/web/lib/api/dashboard/work-plans.ts
 *   - apps/web/lib/hooks/dashboard/useWorkPlans.ts
 *
 * NAMING NOTE — `@hrm/types` exports `WorkPlanResource` (and
 * `WorkPlanDetail` / `WorkPlanDetailEmployee` after PR #30 review). This
 * contract file uses the spec-era short name `WorkPlan` — informational only,
 * the implementation uses the shipped names.
 */

import type {
  WorkPlan,
  EmployeeOption,
  ApiResponse,
  PaginatedResponse,
} from '@hrm/types';
import type {
  CreateWorkPlanDto,
  UpdateWorkPlanDto,
  AssignWorkPlanDto,
  WorkPlanQueryDto,
} from '@hrm/dto';

// ─── Query-key factory ────────────────────────────────────────────────────

export const workPlansKeys = {
  all: ['work-plans'] as const,
  list: (query: WorkPlanQueryDto) => ['work-plans', 'list', query] as const,
  detail: (id: string) => ['work-plans', 'detail', id] as const,
  employeeCandidates: () => ['work-plans', 'employee-candidates'] as const,
};

// ─── API client ───────────────────────────────────────────────────────────

export interface WorkPlansApi {
  /** GET /admin/work-plans — paginated list. */
  listWorkPlans(
    query: WorkPlanQueryDto
  ): Promise<PaginatedResponse<WorkPlan>>;

  /** GET /admin/work-plans/:id — detail with assigned employees. */
  getWorkPlan(id: string): Promise<ApiResponse<WorkPlan>>;

  /** POST /admin/work-plans — create. */
  createWorkPlan(
    payload: CreateWorkPlanDto
  ): Promise<ApiResponse<WorkPlan>>;

  /** PUT /admin/work-plans/:id — update. */
  updateWorkPlan(
    id: string,
    payload: UpdateWorkPlanDto
  ): Promise<ApiResponse<WorkPlan>>;

  /** DELETE /admin/work-plans/:id — soft delete. May 409 if active assignments exist. */
  deleteWorkPlan(id: string): Promise<ApiResponse<{ id: string }>>;

  /** POST /admin/work-plans/:id/assign — re-assigns employees. */
  assignEmployees(
    id: string,
    payload: AssignWorkPlanDto
  ): Promise<ApiResponse<{ assigned_count: number; ended_count: number }>>;

  /** GET /admin/employees?per_page=200 — candidate list for the form combobox. */
  listEmployeeCandidates(): Promise<EmployeeOption[]>;
}

// ─── Hooks ────────────────────────────────────────────────────────────────

import type { UseQueryResult, UseMutationResult } from '@tanstack/react-query';

export interface UseWorkPlansHooks {
  useWorkPlansList(
    query: WorkPlanQueryDto
  ): UseQueryResult<PaginatedResponse<WorkPlan>>;

  useWorkPlan(id: string): UseQueryResult<WorkPlan>;

  useEmployeeCandidates(): UseQueryResult<EmployeeOption[]>;

  useCreateWorkPlan(): UseMutationResult<
    ApiResponse<WorkPlan>,
    Error,
    CreateWorkPlanDto
  >;

  useUpdateWorkPlan(): UseMutationResult<
    ApiResponse<WorkPlan>,
    Error,
    { id: string; payload: UpdateWorkPlanDto }
  >;

  useDeleteWorkPlan(): UseMutationResult<
    ApiResponse<{ id: string }>,
    Error,
    string
  >;

  useAssignEmployees(): UseMutationResult<
    ApiResponse<{ assigned_count: number; ended_count: number }>,
    Error,
    { id: string; payload: AssignWorkPlanDto }
  >;
}

// ─── Re-assignment helper (pure function — testable in isolation) ─────────

export type ReassignmentDiff = {
  employee_id: string;
  employee_name: string;
  current_plan: { id: string; name: string };
};

/**
 * Given the form's selected employees and the current work plan's id (or null
 * for create mode, before the plan is created), return the set of selected
 * employees who would be MOVED from a different active plan. WorkPlanForm uses
 * this result to decide whether to show WorkPlanReassignConfirm.
 */
export function computeReassignmentDiff(
  selected: EmployeeOption[],
  thisPlanId: string | null
): ReassignmentDiff[] {
  return selected
    .filter(
      (e) =>
        e.current_work_plan && e.current_work_plan.id !== thisPlanId
    )
    .map((e) => ({
      employee_id: e.id,
      employee_name: e.name,
      // current_work_plan is non-null after the filter above — TS flow narrowing.
      current_plan: e.current_work_plan!,
    }));
}
