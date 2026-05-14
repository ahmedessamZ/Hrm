/**
 * M26 Holidays — frontend API client + TanStack Query hook contracts.
 *
 * This file is a CONTRACT (TypeScript signatures only) — implementations land in
 *   apps/web/lib/api/dashboard/holidays.ts          (raw API client functions)
 *   apps/web/lib/hooks/dashboard/useHolidays.ts     (TanStack Query hooks + invalidations)
 *
 * Imported by component authors (HolidayTable, HolidayForm, HolidayToolbar) so they
 * can stub against the agreed shape while the API client is being implemented.
 *
 * No runtime code; safe to import from anywhere.
 */

import type {
  PaginatedResponse,
  HolidayResource,
} from '@hrm/types';
import type {
  CreateHolidayDto,
  UpdateHolidayDto,
} from '@hrm/dto';
import type { UseQueryResult, UseMutationResult } from '@tanstack/react-query';
import type { HolidayFilterState } from './data-model.types';

// ─────────────────────────────────────────────────────────────────────────────
// Query key factory
// ─────────────────────────────────────────────────────────────────────────────

export const holidayKeys = {
  all: ['holidays'] as const,
  lists: () => [...holidayKeys.all, 'list'] as const,
  list: (filters: HolidayFilterState) =>
    [...holidayKeys.lists(), filters] as const,
  details: () => [...holidayKeys.all, 'detail'] as const,
  detail: (id: string) => [...holidayKeys.details(), id] as const,
};

// ─────────────────────────────────────────────────────────────────────────────
// API client functions (apps/web/lib/api/dashboard/holidays.ts)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/v1/admin/holidays
 *
 * Query string mapping (HolidayFilterState → URLSearchParams):
 *   year             → ?year=YYYY
 *   search           → ?search=...
 *   is_recurring     → ?is_recurring=true|false (omit if undefined)
 *   department_id    → ?department_id=<uuid> (omit if undefined)
 *   include_inactive → ?include_inactive=true|false
 *   page             → ?page=N
 *   per_page         → ?per_page=N
 *   type             → NOT SENT (R4 — client-side filter)
 *
 * Default sort honored from backend: date asc, id asc (R11).
 */
export declare function listHolidays(
  filters: HolidayFilterState,
): Promise<PaginatedResponse<HolidayResource>>;

/**
 * GET /api/v1/admin/holidays/:id
 *
 * Returns the unwrapped resource — the API client strips the `{status, message,
 * data}` envelope at the hook boundary (`apps/web/.claude/rules/api-client.md`).
 */
export declare function getHoliday(
  id: string,
  locale?: string,
): Promise<HolidayResource>;

/**
 * POST /api/v1/admin/holidays
 *
 * Pre-submit transform: empty-array `departments` becomes `null` (company-wide).
 *   if (payload.departments?.length === 0) payload.departments = null
 *
 * Returns the unwrapped resource — see `getHoliday`.
 */
export declare function createHoliday(
  payload: CreateHolidayDto,
): Promise<HolidayResource>;

/**
 * PUT /api/v1/admin/holidays/:id — same empty-array → null transform applies.
 * Returns the unwrapped resource — see `getHoliday`.
 */
export declare function updateHoliday(
  id: string,
  payload: UpdateHolidayDto,
): Promise<HolidayResource>;

/** DELETE /api/v1/admin/holidays/:id */
export declare function deleteHoliday(id: string): Promise<void>;

// ─────────────────────────────────────────────────────────────────────────────
// TanStack Query hooks (apps/web/lib/hooks/dashboard/useHolidays.ts)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Server-state for the holiday list.
 *
 * - `enabled` always true (the page filter is the only required input; default
 *   year is the current calendar year per the URL state's default).
 * - `keepPreviousData: true` for smooth pagination.
 * - `staleTime: 30 * 1000` (30 s — admin browsing the same page should not
 *   re-fetch on every focus).
 */
export declare function useHolidays(
  filters: HolidayFilterState,
): UseQueryResult<PaginatedResponse<HolidayResource>>;

export declare function useHoliday(
  id: string | undefined,
): UseQueryResult<HolidayResource>;

/** Invalidates `holidayKeys.lists()` on success. Pushes localized success toast. */
export declare function useCreateHoliday(): UseMutationResult<
  HolidayResource,
  Error,
  CreateHolidayDto
>;

/** Invalidates `holidayKeys.lists()` AND `holidayKeys.detail(id)` on success. */
export declare function useUpdateHoliday(
  id: string,
): UseMutationResult<HolidayResource, Error, UpdateHolidayDto>;

/** Invalidates `holidayKeys.lists()` on success. */
export declare function useDeleteHoliday(): UseMutationResult<
  void,
  Error,
  string /* holiday id */
>;

// ─────────────────────────────────────────────────────────────────────────────
// 422 → setError contract
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Each mutation hook accepts an optional second argument (passed via `useCreateHoliday(form)`)
 * that, when provided, automatically maps `ApiError(422, body.errors)` to
 * `form.setError(field, { message })`.
 *
 * For HolidayForm, expected 422 field paths:
 *   name, date, end_date, description, type, is_recurring, is_paid,
 *   departments, color, is_active
 *
 * The cross-year refinement (R3) returns `path: ['end_date']` with message
 *   'Recurring holidays cannot span across years — end_date must have the same year as date'.
 *
 * Translation: the error object's strings come from the backend's i18n
 * resolution (Accept-Language header), so they ARE already localized.
 * Frontend may opt to override with a friendlier translation key — for the
 * cross-year refinement specifically, use `holidays.form.recurringCrossYearError`.
 */
