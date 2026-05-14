'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  portalCancelRequest,
  portalCreateRequest,
  portalGetBalance,
  portalGetRequest,
  portalListAttendanceTypes,
  portalListRequests,
  portalListVacationTypes,
} from '@/lib/api/portal/leaves';
import type { CreateLeaveRequestDto } from '@hrm/dto';

export function usePortalMyRequests(params?: {
  status?: string;
  type?: string;
  page?: number;
  per_page?: number;
}) {
  return useQuery({
    queryKey: ['portal', 'requests', params],
    queryFn: () => portalListRequests(params),
  });
}

export function usePortalMyRequest(id: string) {
  return useQuery({
    queryKey: ['portal', 'requests', id],
    queryFn: () => portalGetRequest(id),
    enabled: !!id,
  });
}

export function usePortalMyBalance(year?: number) {
  return useQuery({
    queryKey: ['portal', 'balance', year],
    queryFn: () => portalGetBalance(year),
  });
}

export function usePortalVacationTypes() {
  return useQuery({
    queryKey: ['portal', 'vacation-types'],
    queryFn: portalListVacationTypes,
    staleTime: 5 * 60_000,
  });
}

export function usePortalAttendanceTypes() {
  return useQuery({
    queryKey: ['portal', 'attendance-types'],
    queryFn: portalListAttendanceTypes,
    staleTime: 60_000,
  });
}

export function usePortalSubmitRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ dto, files }: { dto: CreateLeaveRequestDto; files?: File[] }) =>
      portalCreateRequest(dto, files),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['portal', 'requests'] });
      qc.invalidateQueries({ queryKey: ['portal', 'balance'] });
      qc.invalidateQueries({ queryKey: ['portal', 'attendance-types'] });
    },
  });
}

export function usePortalCancelRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => portalCancelRequest(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ['portal', 'requests'] });
      const previous = qc.getQueriesData({ queryKey: ['portal', 'requests'] });
      // Optimistic: mark status as 'cancelled' in list cache
      qc.setQueriesData({ queryKey: ['portal', 'requests'] }, (old: any) => {
        if (!old?.data) return old;
        return {
          ...old,
          data: old.data.map((r: any) =>
            r.id === id ? { ...r, status: 'cancelled' } : r,
          ),
        };
      });
      return { previous };
    },
    onError: (_err, _id, ctx: any) => {
      if (ctx?.previous) {
        ctx.previous.forEach(([key, val]: [any, any]) => qc.setQueryData(key, val));
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['portal', 'requests'] });
      qc.invalidateQueries({ queryKey: ['portal', 'balance'] });
    },
  });
}
