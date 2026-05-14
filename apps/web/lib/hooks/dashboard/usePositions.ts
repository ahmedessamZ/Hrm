'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import {
  listPositions,
  getPosition,
  createPosition,
  updatePosition,
  deletePosition,
} from '@/lib/api/dashboard/positions';
import type { PositionQueryDto } from '@hrm/dto';
import type { CreatePositionDto, UpdatePositionDto } from '@hrm/dto';

type PositionFilters = Partial<PositionQueryDto>;

function toastErrorTitle(err: Error, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export function usePositions(filters: PositionFilters = {}) {
  return useQuery({
    queryKey: ['positions', filters],
    queryFn: () => listPositions(filters),
    staleTime: 5 * 60 * 1000,
  });
}

export function usePosition(id: string) {
  return useQuery({
    queryKey: ['positions', id],
    queryFn: () => getPosition(id),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useCreatePosition() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreatePositionDto) => createPosition(data),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      useUIStore.getState().pushToast({ variant: 'success', title: result.message });
    },
  });
}

export function useUpdatePosition(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdatePositionDto) => updatePosition(id, data),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      queryClient.invalidateQueries({ queryKey: ['positions', id] });
      useUIStore.getState().pushToast({ variant: 'success', title: result.message });
    },
  });
}

export function useTogglePositionActive() {
  const queryClient = useQueryClient();
  const tc = useTranslations('common.errors');
  return useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      updatePosition(id, { is_active }),
    onMutate: async ({ id, is_active }) => {
      await queryClient.cancelQueries({ queryKey: ['positions'] });
      const snapshot = queryClient.getQueryData(['positions']);
      queryClient.setQueriesData({ queryKey: ['positions'] }, (old: unknown) => {
        if (!old || typeof old !== 'object' || !('data' in old)) return old;
        const paginated = old as { data: Array<{ id: string; is_active: boolean }>; meta: unknown };
        return {
          ...paginated,
          data: paginated.data.map((p) => (p.id === id ? { ...p, is_active } : p)),
        };
      });
      return { snapshot };
    },
    onError: (err, _vars, context) => {
      if (context?.snapshot !== undefined) {
        queryClient.setQueriesData({ queryKey: ['positions'] }, context.snapshot);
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
      queryClient.invalidateQueries({ queryKey: ['positions'] });
    },
  });
}

export function useDeletePosition() {
  const queryClient = useQueryClient();
  const tc = useTranslations('common.errors');
  return useMutation({
    mutationFn: (id: string) => deletePosition(id),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['positions'] });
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
