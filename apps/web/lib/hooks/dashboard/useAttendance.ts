'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { ApiError } from '@/lib/api/client';
import { useUIStore } from '@/stores/ui';
import {
  attendanceKeys,
  createAttendance,
  deleteAttendance,
  getAttendanceStats,
  listAttendance,
  updateAttendance,
  type AttendanceFilterState,
} from '@/lib/api/dashboard/attendance';
import type {
  CreateAttendanceDto,
  UpdateAttendanceDto,
} from '@hrm/dto';

export function useAttendanceList(
  filters: AttendanceFilterState,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: attendanceKeys.list(filters),
    queryFn: () => listAttendance(filters),
    staleTime: 30 * 1000,
    enabled: options?.enabled ?? true,
  });
}

export function useAttendanceStats() {
  return useQuery({
    queryKey: attendanceKeys.stats(),
    queryFn: () => getAttendanceStats(),
    staleTime: 60 * 1000,
    // Refresh every 60s so the "today" snapshot stays current while admins keep the page open.
    refetchInterval: 60 * 1000,
  });
}

// NOTE: lookups for the 409 → edit-pivot flow are imperative, not via a hook —
// `AttendanceFormDialog` calls `getAttendanceByEmployeeAndDate(...)` directly
// inside `onSubmit` after a 409. No `useAttendanceByEmployeeAndDate` hook needed.

export function useCreateAttendance() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('attendance');

  return useMutation({
    mutationFn: (payload: CreateAttendanceDto) => createAttendance(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      pushToast({ variant: 'success', title: t('created_toast') });
    },
    onError: (err) => {
      // 409 is handled by the dialog inline; do NOT toast on 409.
      if (err instanceof ApiError && err.status === 409) return;
      pushToast({ variant: 'error', title: t('create_error_toast') });
    },
  });
}

export function useUpdateAttendance() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('attendance');

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateAttendanceDto }) =>
      updateAttendance(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      pushToast({ variant: 'success', title: t('updated_toast') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('update_error_toast') });
    },
  });
}

export function useDeleteAttendance() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('attendance');

  return useMutation({
    mutationFn: (id: string) => deleteAttendance(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      pushToast({ variant: 'success', title: t('deleted_toast') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('delete_error_toast') });
    },
  });
}
