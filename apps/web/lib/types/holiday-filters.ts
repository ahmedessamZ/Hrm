/**
 * URL-syncable filter state for the Holidays page.
 *
 * The `type` field is a CLIENT-SIDE filter only — `AdminHolidayQuerySchema`
 * has no `type` query param (research finding R4). It's never serialized
 * into the URL or the API query string.
 *
 * **Why `currentYear` is a parameter, not a `new Date().getFullYear()` inline:**
 * The serializer compares `filters.year` against "current year" to decide
 * whether to omit it from the URL. If we called `new Date().getFullYear()`
 * inline, a page load straddling midnight on Jan 1 would produce a hydration
 * mismatch (server rendered with year N, client serializes with year N+1).
 * The authoritative `currentYear` is computed once server-side in `page.tsx`
 * and pinned in client state.
 */

import type { HolidayType } from '@hrm/types';

export interface HolidayFilterState {
  search: string;
  /** Default = `currentYear` passed from the server. Year selector exposes current ± 2. */
  year: number;
  /** R4 — client-side only. 'all' means "no filter". */
  type: HolidayType | 'all';
  /** Tri-state. undefined = "All"; true = recurring only; false = one-time only. */
  is_recurring: boolean | undefined;
  /** Single-select; backend matches dept-array contains OR null/company-wide. */
  department_id: string | undefined;
  /** "Show inactive" toggle. Default false. */
  include_inactive: boolean;
  page: number;
  /** Default 100 — typical year fits in one page; client-side type filter (R4) requires it. */
  per_page: number;
}

export function defaultHolidayFilterState(currentYear: number): HolidayFilterState {
  return {
    search: '',
    year: currentYear,
    type: 'all',
    is_recurring: undefined,
    department_id: undefined,
    include_inactive: false,
    page: 1,
    per_page: 100,
  };
}

const HOLIDAY_TYPES: ReadonlySet<string> = new Set([
  'public',
  'religious',
  'national',
  'company',
]);

function pickString(
  params: Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  const v = params[key];
  return Array.isArray(v) ? v[0] : v;
}

export function holidayFilterFromSearchParams(
  params: Record<string, string | string[] | undefined>,
  currentYear: number,
): HolidayFilterState {
  const defaults = defaultHolidayFilterState(currentYear);
  const search = pickString(params, 'search') ?? '';

  const yearRaw = pickString(params, 'year');
  const year = yearRaw && /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : defaults.year;

  const typeRaw = pickString(params, 'type');
  const type =
    typeRaw && HOLIDAY_TYPES.has(typeRaw)
      ? (typeRaw as HolidayType)
      : defaults.type;

  const recurringRaw = pickString(params, 'recurring');
  const is_recurring =
    recurringRaw === 'true' ? true : recurringRaw === 'false' ? false : undefined;

  const department_id = pickString(params, 'dept');
  const include_inactive = pickString(params, 'include_inactive') === 'true';

  const pageRaw = pickString(params, 'page');
  const page = pageRaw ? Math.max(1, Number(pageRaw) || 1) : defaults.page;

  const perPageRaw = pickString(params, 'per_page');
  const per_page = perPageRaw
    ? Math.min(100, Math.max(1, Number(perPageRaw) || defaults.per_page))
    : defaults.per_page;

  return {
    search,
    year,
    type,
    is_recurring,
    department_id,
    include_inactive,
    page,
    per_page,
  };
}

export function holidayFilterToSearchParams(
  filters: HolidayFilterState,
  currentYear: number,
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.year !== currentYear) {
    params.set('year', String(filters.year));
  }
  // type is client-side only — never serialize
  if (filters.is_recurring === true) params.set('recurring', 'true');
  if (filters.is_recurring === false) params.set('recurring', 'false');
  if (filters.department_id) params.set('dept', filters.department_id);
  if (filters.include_inactive) params.set('include_inactive', 'true');
  if (filters.page > 1) params.set('page', String(filters.page));
  if (filters.per_page !== 100) params.set('per_page', String(filters.per_page));
  return params;
}
