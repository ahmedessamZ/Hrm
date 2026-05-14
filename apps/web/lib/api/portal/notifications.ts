import { apiFetch } from '@/lib/api/client';
import type { ApiResponse, PaginatedResponse } from '@hrm/types';

export interface PortalNotification {
  id: string;
  title: string;
  body: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

// Wire format is snake_case here — the notification controller does not pass
// its response through the camelCase serializer used by other endpoints.
// See apps/api/src/notification/notification-employee.controller.ts.
export function portalGetUnreadCount() {
  return apiFetch<ApiResponse<{ unread_count: number }>>(
    '/employee/notifications/unread-count',
  );
}

export function portalListNotifications(params?: { page?: number; per_page?: number }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.per_page) qs.set('per_page', String(params.per_page));
  const query = qs.toString();
  return apiFetch<PaginatedResponse<PortalNotification>>(
    `/employee/notifications${query ? `?${query}` : ''}`,
  );
}

export function portalMarkNotificationRead(id: string) {
  return apiFetch<ApiResponse<null>>(`/employee/notifications/${id}/read`, { method: 'PATCH' });
}

export function portalMarkAllNotificationsRead() {
  return apiFetch<ApiResponse<null>>('/employee/notifications/read-all', { method: 'PATCH' });
}
