'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  portalGetUnreadCount,
  portalListNotifications,
  portalMarkAllNotificationsRead,
  portalMarkNotificationRead,
} from '@/lib/api/portal/notifications';

export function usePortalUnreadCount() {
  return useQuery({
    queryKey: ['portal', 'notifications', 'unread-count'],
    queryFn: portalGetUnreadCount,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}

export function usePortalNotifications(params?: { page?: number; per_page?: number }) {
  return useQuery({
    queryKey: ['portal', 'notifications', 'list', params],
    queryFn: () => portalListNotifications(params),
  });
}

export function usePortalMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => portalMarkNotificationRead(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['portal', 'notifications'] });
    },
  });
}

export function usePortalMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: portalMarkAllNotificationsRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['portal', 'notifications'] });
    },
  });
}
