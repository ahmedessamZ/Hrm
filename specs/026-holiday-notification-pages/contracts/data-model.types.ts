/**
 * M26 — Frontend-only data shapes (URL-syncable filter state, broadcast target
 * discriminated union, recipient-preview model).
 *
 * No runtime code; these types live alongside the implementation at
 *   apps/web/lib/types/holiday-filters.ts
 *   apps/web/lib/types/notification-filters.ts
 *   apps/web/lib/types/broadcast-target.ts
 * (or co-located with their hooks; finalize at task time).
 *
 * See data-model.md §3 for the full discussion.
 */

import type { HolidayType } from '@hrm/types';

// ─────────────────────────────────────────────────────────────────────────────
// Filter state (URL-syncable)
// ─────────────────────────────────────────────────────────────────────────────

export interface HolidayFilterState {
  search: string;
  /** Default = current calendar year. Year selector exposes current ± 2. */
  year: number;
  /** R4 — client-side only; not sent to backend. 'all' means "no filter". */
  type: HolidayType | 'all';
  /** Tri-state. undefined = "All"; true = recurring only; false = one-time only. */
  is_recurring: boolean | undefined;
  /** Single-select per backend filter (matches dept-array contains OR null). */
  department_id: string | undefined;
  /** "Show inactive" toggle. Default false. */
  include_inactive: boolean;
  page: number;
  /** Default 100 — typical year fits in one page; client-side type filter (R4) requires it. */
  per_page: number;
}

export interface NotificationFilterState {
  search: string;
  /** R1 — M13 enum. 'all' means "no filter". */
  type: 'announcement' | 'reminder' | 'alert' | 'system' | 'all';
  /**
   * R2 — M26 UI restricts to all/department/individual. 'any' = no filter.
   * 'position' is intentionally absent (would only ever match legacy data).
   */
  target_type: 'all' | 'department' | 'individual' | 'any';
  page: number;
  /** Default 15 — backend QueryNotificationSchema default. */
  limit: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Broadcast target — discriminated union for type-safe form state
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The BroadcastForm tracks target selection as a discriminated union internally
 * to ensure the picker for one mode doesn't leak into the payload of another.
 * Serialized to {target_type, target_ids} at submit time via `serializeTargetMode`.
 */
export type BroadcastTargetMode =
  | { kind: 'all' }
  | { kind: 'department'; department_ids: string[] }
  | { kind: 'individual'; employee_ids: string[] };

export function serializeTargetMode(mode: BroadcastTargetMode): {
  target_type: 'all' | 'department' | 'individual';
  target_ids: string[];
} {
  switch (mode.kind) {
    case 'all':
      return { target_type: 'all', target_ids: [] };
    case 'department':
      return { target_type: 'department', target_ids: mode.department_ids };
    case 'individual':
      return { target_type: 'individual', target_ids: mode.employee_ids };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Recipient preview (drives BroadcastRecipientPreview component text)
// ─────────────────────────────────────────────────────────────────────────────

export type BroadcastRecipientPreview =
  | { kind: 'all' }
  | {
      kind: 'department';
      total: number;
      departments: number;
      isLoading: boolean;
    }
  | { kind: 'individual'; total: number };

/**
 * Pure helper. Lives at apps/web/lib/helpers/computeBroadcastRecipientPreview.ts.
 * Tested in __tests__/computeBroadcastRecipientPreview.test.ts.
 */
export declare function computeBroadcastRecipientPreview(
  mode: BroadcastTargetMode,
  /** From useRecipientCountForDepartments(); undefined while parallel queries load. */
  deptTotal: number | undefined,
): BroadcastRecipientPreview;

// ─────────────────────────────────────────────────────────────────────────────
// URL serialization helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Default state factories. Used by both the server component (`searchParams` →
 * filter state) and the page client (filter state → `URLSearchParams`).
 */
export declare function defaultHolidayFilterState(): HolidayFilterState;

export declare function defaultNotificationFilterState(): NotificationFilterState;

/**
 * URL → state. Reads from Next.js `searchParams` (string | string[] | undefined).
 * Falls back to defaults for unparseable values.
 */
export declare function holidayFilterFromSearchParams(
  params: Record<string, string | string[] | undefined>,
): HolidayFilterState;

export declare function notificationFilterFromSearchParams(
  params: Record<string, string | string[] | undefined>,
): NotificationFilterState;

/** State → URLSearchParams. Omits keys whose value equals the default. */
export declare function holidayFilterToSearchParams(
  filters: HolidayFilterState,
): URLSearchParams;

export declare function notificationFilterToSearchParams(
  filters: NotificationFilterState,
): URLSearchParams;
