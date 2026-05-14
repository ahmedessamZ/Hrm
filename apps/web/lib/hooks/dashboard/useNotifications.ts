'use client';

import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  broadcastNotification,
  getNotification,
  getRecipientCountForDepartment,
  listNotifications,
} from '@/lib/api/dashboard/notifications';
import type {
  NotificationResource,
  PaginatedResponse,
} from '@hrm/types';
import type { CreateBroadcastDto } from '@hrm/dto';
import type { NotificationFilterState } from '@/lib/types/notification-filters';
import { useUIStore } from '@/stores/ui';

export const notificationKeys = {
  all: ['notifications'] as const,
  lists: () => [...notificationKeys.all, 'list'] as const,
  list: (filters: NotificationFilterState) =>
    [...notificationKeys.lists(), filters] as const,
  details: () => [...notificationKeys.all, 'detail'] as const,
  detail: (id: string) => [...notificationKeys.details(), id] as const,
};

const employeeCountByDept = (deptId: string) =>
  ['employees', 'count-by-dept', deptId] as const;

export function useNotifications(
  filters: NotificationFilterState,
  initialData?: PaginatedResponse<NotificationResource>,
) {
  return useQuery<PaginatedResponse<NotificationResource>>({
    queryKey: notificationKeys.list(filters),
    queryFn: () => listNotifications(filters),
    initialData,
    // Broadcasts are an append-only historical log — once a row is in the
    // page, it doesn't change. A few minutes of freshness is fine, and saves
    // a refetch on every focus event.
    staleTime: 5 * 60 * 1000,
    // Keep the previous page's rows visible while the next page fetches.
    placeholderData: keepPreviousData,
  });
}

export function useNotification(id: string | undefined) {
  return useQuery<NotificationResource>({
    queryKey: notificationKeys.detail(id ?? ''),
    queryFn: () => getNotification(id!),
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// US3 — broadcast mutation + recipient-count fan-out
// ─────────────────────────────────────────────────────────────────────────────

export function useBroadcastNotification() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((s) => s.pushToast);
  const t = useTranslations('notifications');
  return useMutation({
    mutationFn: (data: CreateBroadcastDto) => broadcastNotification(data),
    onSuccess: (notification) => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.lists() });
      pushToast({
        variant: 'success',
        title: t('broadcast.success', { count: notification.recipients_count }),
      });
    },
    onError: () => {
      pushToast({ variant: 'error', title: t('broadcast.error') });
    },
  });
}

/**
 * Parallel-fan-out hook for the broadcast preview. Issues one parallel query
 * per selected department; sums `meta.total` once all queries succeed.
 *
 * Returns:
 *   { data: number | undefined; isLoading: boolean; isError: boolean }
 *
 * `data === undefined` while ANY parallel query is loading.
 * Cache key per dept: `['employees', 'count-by-dept', <deptId>]`.
 * staleTime: 5 minutes.
 *
 * Per research finding R10 — no double-counting because employees have a
 * single `department_id`.
 */
export function useRecipientCountForDepartments(deptIds: string[]): {
  data: number | undefined;
  isLoading: boolean;
  isError: boolean;
} {
  const sortedIds = [...deptIds].sort();

  const queries = useQueries({
    queries: sortedIds.map((id) => ({
      queryKey: employeeCountByDept(id),
      queryFn: () => getRecipientCountForDepartment(id),
      staleTime: 5 * 60 * 1000,
    })),
  });

  if (sortedIds.length === 0) {
    return { data: 0, isLoading: false, isError: false };
  }

  const isLoading = queries.some((q) => q.isLoading);
  const isError = queries.some((q) => q.isError);
  const allSuccess = queries.every((q) => q.isSuccess);
  const data = allSuccess
    ? queries.reduce((sum, q) => sum + (q.data ?? 0), 0)
    : undefined;

  return { data, isLoading, isError };
}
