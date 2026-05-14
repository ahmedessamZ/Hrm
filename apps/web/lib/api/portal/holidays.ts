import { apiFetch } from '@/lib/api/client';
import type { PaginatedResponse } from '@hrm/types';

export interface HolidayResource {
  id: string;
  name: string;
  date: string;       // 'YYYY-MM-DD'
  is_recurring: boolean;
  created_at: string;
}

export function portalListHolidays(params?: { page?: number; per_page?: number; upcoming?: boolean }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.per_page) qs.set('per_page', String(params.per_page));
  if (params?.upcoming) qs.set('upcoming', 'true');
  const query = qs.toString();
  return apiFetch<PaginatedResponse<HolidayResource>>(
    `/employee/holidays${query ? `?${query}` : ''}`,
  );
}
