'use client';

import { useQuery } from '@tanstack/react-query';
import { portalListHolidays } from '@/lib/api/portal/holidays';

export function usePortalHolidays(params?: { page?: number; per_page?: number; upcoming?: boolean }) {
  return useQuery({
    queryKey: ['portal', 'holidays', params],
    queryFn: () => portalListHolidays(params),
    staleTime: 10 * 60_000,
  });
}

export function usePortalUpcomingHolidays() {
  return usePortalHolidays({ upcoming: true, per_page: 5 });
}
