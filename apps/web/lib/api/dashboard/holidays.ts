// Holidays API client (M26).
// Routes every call through `apiFetch` per `apps/web/.claude/rules/api-client.md`.
// Codebase convention: named function exports.

import { apiFetch } from '@/lib/api/client';
import type {
  ApiResponse,
  HolidayResource,
  PaginatedResponse,
  PaginationMeta,
} from '@hrm/types';
import type { CreateHolidayDto, UpdateHolidayDto } from '@hrm/dto';
import type { HolidayFilterState } from '@/lib/types/holiday-filters';

/**
 * Build a query string from the current `HolidayFilterState`.
 *
 * NOTE: `type` is intentionally NOT serialized — `AdminHolidayQuerySchema` has
 * no `type` param. The Type filter operates client-side (research finding R4).
 */
function buildQuery(filters: HolidayFilterState): URLSearchParams {
  const params = new URLSearchParams();
  params.set('year', String(filters.year));
  if (filters.search) params.set('search', filters.search);
  if (filters.is_recurring !== undefined) {
    params.set('is_recurring', String(filters.is_recurring));
  }
  if (filters.department_id) params.set('department_id', filters.department_id);
  if (filters.include_inactive) params.set('include_inactive', 'true');
  params.set('page', String(filters.page));
  params.set('per_page', String(filters.per_page));
  return params;
}

export async function listHolidays(
  filters: HolidayFilterState,
  locale?: string,
): Promise<PaginatedResponse<HolidayResource>> {
  const params = buildQuery(filters);
  const res = await apiFetch<
    ApiResponse<HolidayResource[]> & { meta: PaginationMeta }
  >(`/admin/holidays?${params}`, {}, locale);
  return { data: res.data ?? [], meta: res.meta! };
}

export async function getHoliday(
  id: string,
  locale?: string,
): Promise<HolidayResource> {
  const res = await apiFetch<ApiResponse<HolidayResource>>(
    `/admin/holidays/${id}`,
    {},
    locale,
  );
  return res.data!;
}

/**
 * Pre-submit transform: empty `departments` array → `null` (company-wide).
 * The shared form holds `departments: string[]` (always an array); the API
 * shape accepts `string[] | null`. Spec acceptance criterion: "Departments
 * multi-select submits `departments: string[]` when at least one is chosen,
 * and `departments: null` (company-wide) when empty."
 */
function normalizeDepartments<T extends { departments?: string[] | null }>(
  payload: T,
): T {
  if (Array.isArray(payload.departments) && payload.departments.length === 0) {
    return { ...payload, departments: null };
  }
  return payload;
}

export async function createHoliday(
  data: CreateHolidayDto,
): Promise<HolidayResource> {
  const res = await apiFetch<ApiResponse<HolidayResource>>('/admin/holidays', {
    method: 'POST',
    body: JSON.stringify(normalizeDepartments(data)),
  });
  return res.data!;
}

export async function updateHoliday(
  id: string,
  data: UpdateHolidayDto,
): Promise<HolidayResource> {
  const res = await apiFetch<ApiResponse<HolidayResource>>(
    `/admin/holidays/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify(normalizeDepartments(data)),
    },
  );
  return res.data!;
}

export async function deleteHoliday(id: string): Promise<void> {
  await apiFetch<ApiResponse<null>>(`/admin/holidays/${id}`, {
    method: 'DELETE',
  });
}
