'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import {
  listDepartments,
  getDepartment,
  createDepartment,
  updateDepartment,
  deleteDepartment,
} from '@/lib/api/dashboard/departments';
import type { DepartmentQueryDto } from '@hrm/dto';
import type { CreateDepartmentDto, UpdateDepartmentDto } from '@hrm/dto';

type DepartmentFilters = Partial<DepartmentQueryDto>;

function toastErrorTitle(err: Error, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export function useDepartments(filters: DepartmentFilters = {}) {
  return useQuery({
    queryKey: ['departments', filters],
    queryFn: () => listDepartments(filters),
    staleTime: 5 * 60 * 1000,
  });
}

export function useDepartment(id: string) {
  return useQuery({
    queryKey: ['departments', id],
    queryFn: () => getDepartment(id),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useCreateDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateDepartmentDto) => createDepartment(data),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      useUIStore.getState().pushToast({ variant: 'success', title: result.message });
    },
  });
}

export function useUpdateDepartment(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateDepartmentDto) => updateDepartment(id, data),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['departments', id] });
      useUIStore.getState().pushToast({ variant: 'success', title: result.message });
    },
  });
}

export function useToggleDepartmentActive() {
  const queryClient = useQueryClient();
  const tc = useTranslations('common.errors');
  return useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      updateDepartment(id, { is_active }),
    onMutate: async ({ id, is_active }) => {
      await queryClient.cancelQueries({ queryKey: ['departments'] });
      const snapshot = queryClient.getQueryData(['departments']);
      queryClient.setQueriesData({ queryKey: ['departments'] }, (old: unknown) => {
        if (!old || typeof old !== 'object' || !('data' in old)) return old;
        const paginated = old as { data: Array<{ id: string; is_active: boolean }>; meta: unknown };
        return {
          ...paginated,
          data: paginated.data.map((d) => (d.id === id ? { ...d, is_active } : d)),
        };
      });
      return { snapshot };
    },
    onError: (err, _vars, context) => {
      if (context?.snapshot !== undefined) {
        queryClient.setQueriesData({ queryKey: ['departments'] }, context.snapshot);
      }
      useUIStore.getState().pushToast({
        variant: 'error',
        title: toastErrorTitle(err, tc('generic')),
      });
    },
    onSuccess: (result) => {
      useUIStore.getState().pushToast({ variant: 'success', title: result.message });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
  });
}

export function useDeleteDepartment() {
  const queryClient = useQueryClient();
  const tc = useTranslations('common.errors');
  return useMutation({
    mutationFn: (id: string) => deleteDepartment(id),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      useUIStore.getState().pushToast({ variant: 'success', title: result.message });
    },
    onError: (error: Error) => {
      useUIStore.getState().pushToast({
        variant: 'error',
        title: toastErrorTitle(error, tc('generic')),
      });
    },
  });
}
