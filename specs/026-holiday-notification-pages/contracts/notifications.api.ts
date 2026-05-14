/**
 * M26 Notifications — frontend API client + TanStack Query hook contracts.
 *
 * This file is a CONTRACT (TypeScript signatures only) — implementations land in
 *   apps/web/lib/api/dashboard/notifications.ts          (raw API client functions)
 *   apps/web/lib/hooks/dashboard/useNotifications.ts     (TanStack Query hooks + invalidations)
 *
 * Imported by component authors (NotificationList, NotificationCard, BroadcastForm,
 * BroadcastRecipientPreview) so they can stub against the agreed shape while the
 * API client is being implemented.
 *
 * No runtime code; safe to import from anywhere.
 */

import type {
  PaginatedResponse,
  NotificationResource,
} from '@hrm/types';
import type { CreateBroadcastDto } from '@hrm/dto';
import type { UseQueryResult, UseMutationResult } from '@tanstack/react-query';
import type { NotificationFilterState } from './data-model.types';

// ─────────────────────────────────────────────────────────────────────────────
// Query key factory
// ─────────────────────────────────────────────────────────────────────────────

export const notificationKeys = {
  all: ['notifications'] as const,
  lists: () => [...notificationKeys.all, 'list'] as const,
  list: (filters: NotificationFilterState) =>
    [...notificationKeys.lists(), filters] as const,
  details: () => [...notificationKeys.all, 'detail'] as const,
  detail: (id: string) => [...notificationKeys.details(), id] as const,
  /** Sorted IDs make `[A,B]` and `[B,A]` share cache. */
  recipientPreview: (deptIds: string[]) =>
    [...notificationKeys.all, 'preview', [...deptIds].sort()] as const,
};

// ─────────────────────────────────────────────────────────────────────────────
// API client functions (apps/web/lib/api/dashboard/notifications.ts)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/v1/admin/notifications
 *
 * Query string mapping (NotificationFilterState → URLSearchParams):
 *   search       → ?search=...
 *   type         → ?type=announcement|reminder|alert|system  (R1 — M13 enum)
 *   target_type  → ?target_type=all|department|individual    (R2 — `position` not exposed in M26 UI)
 *   page         → ?page=N
 *   limit        → ?limit=N
 *
 * Backend default sort: created_at desc.
 */
export declare function listNotifications(
  filters: NotificationFilterState,
): Promise<PaginatedResponse<NotificationResource>>;

/**
 * GET /api/v1/admin/notifications/:id
 *
 * Returns the unwrapped resource — the API client strips the `{status, message,
 * data}` envelope at the hook boundary (`apps/web/.claude/rules/api-client.md`).
 */
export declare function getNotification(
  id: string,
  locale?: string,
): Promise<NotificationResource>;

/**
 * POST /api/v1/admin/notifications/broadcast — see BroadcastTargetMode serialization.
 * Returns the unwrapped resource.
 */
export declare function broadcastNotification(
  payload: CreateBroadcastDto,
): Promise<NotificationResource>;

/**
 * Live recipient-count helper for the broadcast preview when `target_type=department`.
 *
 * Issues N parallel `GET /admin/employees?department_id=<id>&per_page=1` calls and
 * sums each response's `meta.total`. No double-counting because employees have a
 * single `department_id` per the M03 schema (R10).
 *
 * Returns `undefined` while ANY of the N parallel queries is loading; otherwise
 * returns the summed total.
 *
 * Caller pattern (used by the hook below; do not call this raw in components):
 *   const { data, isLoading } = useRecipientCountForDepartments(deptIds);
 */
export declare function getRecipientCountForDepartments(
  deptIds: string[],
): Promise<number>;

// ─────────────────────────────────────────────────────────────────────────────
// TanStack Query hooks (apps/web/lib/hooks/dashboard/useNotifications.ts)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Server-state for the broadcast history.
 *
 * - `keepPreviousData: true` for smooth pagination.
 * - `staleTime: 15 * 1000` (15 s — broadcasts are user-initiated; cache freshness
 *   matters less than for live data).
 */
export declare function useNotifications(
  filters: NotificationFilterState,
): UseQueryResult<PaginatedResponse<NotificationResource>>;

export declare function useNotification(
  id: string | undefined,
): UseQueryResult<NotificationResource>;

/** Invalidates `notificationKeys.lists()` on success. */
export declare function useBroadcastNotification(): UseMutationResult<
  NotificationResource,
  Error,
  CreateBroadcastDto
>;

/**
 * Live recipient count for the BroadcastForm preview.
 *
 * Internally uses `useQueries` to fan out to N parallel `?department_id=X&per_page=1`
 * calls (one per department). Sums `meta.total` once all queries succeed.
 *
 * Cache key per dept: `['employees', 'count-by-dept', <deptId>]`.
 * staleTime: 5 minutes (count drifts slowly).
 *
 * Returns:
 *   { data: number | undefined; isLoading: boolean; isError: boolean }
 *
 * `data === undefined` while ANY parallel query is loading; treats individual
 * dept query errors as `isError: true` (preview shows fallback "—" while erroring).
 */
export declare function useRecipientCountForDepartments(
  deptIds: string[],
): {
  data: number | undefined;
  isLoading: boolean;
  isError: boolean;
};

// ─────────────────────────────────────────────────────────────────────────────
// 422 → setError contract
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `useBroadcastNotification` accepts an optional second argument (the RHF `form`)
 * that, when provided, maps `ApiError(422, body.errors)` to `form.setError`.
 *
 * Expected 422 field paths:
 *   title, body, type, target_type, target_ids
 *
 * The cross-field refinement "target_ids required when target_type !== 'all'"
 * returns `path: ['target_ids']`.
 */
