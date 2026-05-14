import { Suspense } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { Skeleton } from '@/components/ui/skeleton';
import { PositionsClient } from '@/components/dashboard/positions/PositionsClient';
import type { ApiResponse, DepartmentListItem, PositionResource, PaginationMeta } from '@hrm/types';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('positions');
  return { title: t('title') };
}

function PositionsPageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-10 w-36" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-10 flex-1" />
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-10 w-40" />
      </div>
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-40 w-full" />
        ))}
      </div>
    </div>
  );
}

const EMPTY_LIST = {
  data: [] as PositionResource[],
  meta: { page: 1, limit: 100, total: 0, totalPages: 1 } as PaginationMeta,
};

export default async function PositionsPage() {
  const locale = await getLocale();

  let initialData = EMPTY_LIST;
  let initialDepartments: DepartmentListItem[] = [];

  try {
    const [positionsRes, departmentsRes] = await Promise.all([
      serverApiFetch<ApiResponse<PositionResource[]> & { meta: PaginationMeta }>(
        '/admin/positions?page=1&per_page=100&is_active=all',
        {},
        locale
      ),
      serverApiFetch<ApiResponse<DepartmentListItem[]>>(
        '/admin/departments?per_page=100&is_active=all',
        {},
        locale
      ),
    ]);

    initialData = { data: positionsRes.data ?? [], meta: positionsRes.meta! };
    initialDepartments = departmentsRes.data ?? [];
  } catch {
    // Return empty data — the client will fetch on mount and handle auth errors
  }

  return (
    <Suspense fallback={<PositionsPageSkeleton />}>
      <PositionsClient initialData={initialData} initialDepartments={initialDepartments} />
    </Suspense>
  );
}
