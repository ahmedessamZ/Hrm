'use client';

import { useQuery } from '@tanstack/react-query';
import { portalListMyAssets } from '@/lib/api/portal/assets';

export function usePortalMyAssets(params?: { page?: number; per_page?: number }) {
  return useQuery({
    queryKey: ['portal', 'assets', params],
    queryFn: () => portalListMyAssets(params),
    staleTime: 5 * 60_000,
  });
}
