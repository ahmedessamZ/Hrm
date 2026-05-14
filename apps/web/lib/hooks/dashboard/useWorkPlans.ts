'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { ApiError } from '@/lib/api/client';
import { useUIStore } from '@/stores/ui';
import {
  assignEmployees,
  createWorkPlan,
  deleteWorkPlan,
  getWorkPlan,
  listWorkPlans,
  updateWorkPlan,
  workPlansKeys,
} from '@/lib/api/dashboard/work-plans';
import type {
  CreateWorkPlanDto,
  UpdateWorkPlanDto,
  AssignWorkPlanDto,
  WorkPlanQueryDto,
} from '@hrm/dto';

export function useWorkPlansList(query: Partial<WorkPlanQueryDto>) {
  return useQuery({
    queryKey: workPlansKeys.list(query),
    queryFn: () => listWorkPlans(query),
    staleTime: 30 * 1000,
  });
}

export function useWorkPlan(id: string) {
  return useQuery({
    queryKey: workPlansKeys.detail(id),
    queryFn: () => getWorkPlan(id),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useCreateWorkPlan() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('work_plans');
  return useMutation({
    mutationFn: (payload: CreateWorkPlanDto) => createWorkPlan(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workPlansKeys.all });
      pushToast({ variant: 'success', title: t('created_toast') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('create_error_toast') });
    },
  });
}

export function useUpdateWorkPlan() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('work_plans');
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateWorkPlanDto }) =>
      updateWorkPlan(id, payload),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: workPlansKeys.all });
      queryClient.invalidateQueries({ queryKey: workPlansKeys.detail(vars.id) });
      pushToast({ variant: 'success', title: t('updated_toast') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('update_error_toast') });
    },
  });
}

export function useDeleteWorkPlan() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('work_plans');
  return useMutation({
    mutationFn: (id: string) => deleteWorkPlan(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workPlansKeys.all });
      pushToast({ variant: 'success', title: t('deleted_toast') });
    },
    onError: (err) => {
      // 409 → backend rejected because of active assignments. All other failures
      // get the generic delete error toast.
      const titleKey =
        err instanceof ApiError && err.status === 409
          ? 'delete_blocked_toast'
          : 'delete_error_toast';
      pushToast({ variant: 'error', title: t(titleKey) });
    },
  });
}

export function useAssignEmployees() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('work_plans');
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: AssignWorkPlanDto }) =>
      assignEmployees(id, payload),
    onSuccess: (data, vars) => {
      queryClient.invalidateQueries({ queryKey: workPlansKeys.all });
      queryClient.invalidateQueries({ queryKey: workPlansKeys.detail(vars.id) });
      // Also bust the employees-select cache so the combobox picks up new current_work_plan info.
      queryClient.invalidateQueries({ queryKey: ['employees-select'] });
      pushToast({
        variant: 'success',
        title: t('assignment_toast', {
          assigned: data.assigned_count,
          ended: data.ended_count,
        }),
      });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('assignment_error_toast') });
    },
  });
}

/**
 * Builds a Map<employeeId, { id, name }> from all active work-plan assignments.
 * Fetches all plans then their details in parallel (N+1, intentional temporary
 * measure until the employees-select endpoint exposes current_work_plan).
 */
export function useEmployeeCurrentPlanMap() {
  return useQuery({
    queryKey: ['employees-current-plan-map'],
    queryFn: async () => {
      const list = await listWorkPlans({ per_page: 100 });
      const map = new Map<string, { id: string; name: string }>();
      const results = await Promise.allSettled(list.data.map((p) => getWorkPlan(p.id)));
      for (const result of results) {
        if (result.status !== 'fulfilled') continue;
        const detail = result.value;
        for (const emp of detail.employees ?? []) {
          if (!emp.effective_to) {
            map.set(emp.id, { id: detail.id, name: detail.name });
          }
        }
      }
      return map;
    },
    staleTime: 30 * 1000,
  });
}
