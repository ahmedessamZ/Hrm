'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  listHolidays,
  getHoliday,
  createHoliday,
  updateHoliday,
  deleteHoliday,
} from '@/lib/api/dashboard/holidays';
import type {
  HolidayResource,
  PaginatedResponse,
} from '@hrm/types';
import type { CreateHolidayDto, UpdateHolidayDto } from '@hrm/dto';
import type { HolidayFilterState } from '@/lib/types/holiday-filters';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';

export const holidayKeys = {
  all: ['holidays'] as const,
  lists: () => [...holidayKeys.all, 'list'] as const,
  list: (filters: HolidayFilterState) =>
    [...holidayKeys.lists(), filters] as const,
  details: () => [...holidayKeys.all, 'detail'] as const,
  detail: (id: string) => [...holidayKeys.details(), id] as const,
};

export function useHolidays(
  filters: HolidayFilterState,
  initialData?: PaginatedResponse<HolidayResource>,
) {
  return useQuery<PaginatedResponse<HolidayResource>>({
    queryKey: holidayKeys.list(filters),
    queryFn: () => listHolidays(filters),
    initialData,
    staleTime: 30 * 1000,
    // Show the previous page's rows while the next page fetches — prevents
    // the table from flashing empty between pages (contract requirement).
    placeholderData: keepPreviousData,
  });
}

export function useHoliday(id: string | undefined) {
  return useQuery<HolidayResource>({
    queryKey: holidayKeys.detail(id ?? ''),
    queryFn: () => getHoliday(id!),
    enabled: !!id,
    staleTime: 30 * 1000,
  });
}

export function useCreateHoliday() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('holidays');
  return useMutation({
    mutationFn: (data: CreateHolidayDto) => createHoliday(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: holidayKeys.all });
      pushToast({ variant: 'success', title: t('toast.created') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toast.createError') });
    },
  });
}

export function useUpdateHoliday(id: string) {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('holidays');
  return useMutation({
    mutationFn: (data: UpdateHolidayDto) => {
      // Defensive guard. Hooks can't be conditional, so HolidayForm declares
      // this with `holiday?.id ?? ''` in create mode where `mutate` is never
      // called. A future refactor that wires `mutate` to a different code
      // path must not fire `PUT /admin/holidays/` with an empty id.
      //
      // Throw an ApiError (not a plain Error) so the form's existing
      // `err instanceof ApiError` catch handles it uniformly — surfaces a
      // generic toast via onError below instead of bubbling up as an
      // unhandled promise rejection.
      if (!id) {
        throw new ApiError(
          400,
          'useUpdateHoliday: mutate called with empty id (likely create-mode misuse)',
        );
      }
      return updateHoliday(id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: holidayKeys.all });
      pushToast({ variant: 'success', title: t('toast.updated') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toast.updateError') });
    },
  });
}

export function useDeleteHoliday() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('holidays');
  return useMutation({
    mutationFn: (id: string) => deleteHoliday(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: holidayKeys.all });
      pushToast({ variant: 'success', title: t('toast.deleted') });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('toast.deleteError') });
    },
  });
}
