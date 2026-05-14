'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useRouter, usePathname } from '@/i18n/navigation';
import { RequestsTabFilter, type RequestTab } from '@/components/dashboard/requests/RequestsTabFilter';
import { RequestsTable } from '@/components/dashboard/requests/RequestsTable';
import { useRequests } from '@/lib/hooks/dashboard/useRequests';
import type { RequestFilters } from '@/lib/api/dashboard/requests';

function getTabStatus(tab: RequestTab): RequestFilters['status'] {
  if (tab === 'all') return undefined;
  return tab;
}

export function RequestsPageClient() {
  const t = useTranslations('requests');
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const activeTab = (searchParams.get('status') ?? 'all') as RequestTab;
  const page = Number(searchParams.get('page') ?? 1);
  const type = (searchParams.get('type') ?? undefined) as RequestFilters['type'];

  const filters: RequestFilters = {
    status: getTabStatus(activeTab),
    page,
    per_page: 20,
    type,
  };

  const { data: allData } = useRequests({});
  const { data: pendingData } = useRequests({ status: 'pending' });
  const { data: approvedData } = useRequests({ status: 'approved' });
  const { data: rejectedData } = useRequests({ status: 'rejected' });

  const counts = {
    all: allData?.meta?.total ?? 0,
    pending: pendingData?.meta?.total ?? 0,
    approved: approvedData?.meta?.total ?? 0,
    rejected: rejectedData?.meta?.total ?? 0,
  };

  function handleTabChange(tab: RequestTab) {
    const params = new URLSearchParams(searchParams.toString());
    if (tab === 'all') {
      params.delete('status');
    } else {
      params.set('status', tab);
    }
    params.delete('page');
    router.push(`${pathname}?${params.toString()}`);
  }

  const handleFiltersChange = useCallback(
    (partial: Partial<RequestFilters>) => {
      const params = new URLSearchParams(searchParams.toString());
      if (partial.page) params.set('page', String(partial.page));
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <RequestsTabFilter
        activeTab={activeTab}
        onTabChange={handleTabChange}
        counts={counts}
      />

      <RequestsTable
        filters={filters}
        onFiltersChange={handleFiltersChange}
      />
    </div>
  );
}
