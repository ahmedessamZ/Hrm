'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { fetchAdminOverview } from '@/lib/api/dashboard/analytics';
import type { AdminOverviewData } from '@hrm/types';

export const ANALYTICS_OVERVIEW_KEY = ['analytics', 'overview'] as const;

export function useAnalyticsOverview(opts?: { initialData?: AdminOverviewData }) {
  const locale = useLocale();
  return useQuery({
    queryKey: ANALYTICS_OVERVIEW_KEY,
    queryFn: async () => {
      const res = await fetchAdminOverview(locale);
      return res.data!;
    },
    refetchInterval: 5 * 60 * 1000,
    refetchIntervalInBackground: false,
    staleTime: 60_000,
    initialData: opts?.initialData,
  });
}
