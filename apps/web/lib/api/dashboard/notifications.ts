// Notifications API client (M26).
// Routes every call through `apiFetch` per `apps/web/.claude/rules/api-client.md`.
// Codebase convention: named function exports.
//
// US2 ships list/get; US3 (broadcast) extends this file with broadcastNotification
// and getRecipientCountForDepartments.

import { apiFetch } from '@/lib/api/client';
import type {
  ApiResponse,
  NotificationResource,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';
import type { CreateBroadcastDto } from '@hrm/dto';
import type { NotificationFilterState } from '@/lib/types/notification-filters';

/**
 * Build a query string from the current `NotificationFilterState`.
 *
 * NOTE: M13 omits `position` from the M26 UI per research finding R2 — the
 * filter state's `target_type` field already enforces this at the type level,
 * so no extra guarding is needed here.
 */
function buildQuery(filters: NotificationFilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.type !== 'all') params.set('type', filters.type);
  if (filters.target_type !== 'any') params.set('target_type', filters.target_type);
  params.set('page', String(filters.page));
  params.set('limit', String(filters.limit));
  return params;
}

export async function listNotifications(
  filters: NotificationFilterState,
  locale?: string,
): Promise<PaginatedResponse<NotificationResource>> {
  const params = buildQuery(filters);
  const res = await apiFetch<
    ApiResponse<NotificationResource[]> & { meta: PaginationMeta }
  >(`/admin/notifications?${params}`, {}, locale);
  return { data: res.data ?? [], meta: res.meta! };
}

export async function getNotification(
  id: string,
  locale?: string,
): Promise<NotificationResource> {
  const res = await apiFetch<ApiResponse<NotificationResource>>(
    `/admin/notifications/${id}`,
    {},
    locale,
  );
  return res.data!;
}

// ─────────────────────────────────────────────────────────────────────────────
// US3 — broadcast send + recipient count fan-out
// ─────────────────────────────────────────────────────────────────────────────

export async function broadcastNotification(
  data: CreateBroadcastDto,
): Promise<NotificationResource> {
  const res = await apiFetch<ApiResponse<NotificationResource>>(
    '/admin/notifications/broadcast',
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  );
  return res.data!;
}

/**
 * Live recipient-count helper for the broadcast preview when target_type='department'.
 *
 * Issues N parallel `GET /admin/employees?department_id=<id>&per_page=1` calls,
 * sums each response's `meta.total`. No double-counting because employees have
 * a single `department_id` per the M03 schema (research finding R10).
 *
 * Returns the sum across all departments.
 */
export async function getRecipientCountForDepartment(
  deptId: string,
  locale?: string,
): Promise<number> {
  const res = await apiFetch<
    ApiResponse<unknown[]> & { meta: PaginationMeta }
  >(`/admin/employees?department_id=${encodeURIComponent(deptId)}&per_page=1`, {}, locale);
  return res.meta?.total ?? 0;
}
