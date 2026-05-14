import { Suspense } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { Skeleton } from '@/components/ui/skeleton';
import { DepartmentsClient } from '@/components/dashboard/departments/DepartmentsClient';
import type { ApiResponse, DepartmentListItem, DepartmentResource, PaginationMeta } from '@hrm/types';
import type { DepartmentRow } from '@/lib/api/dashboard/departments';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('departments');
  return { title: t('title') };
}

function DepartmentsPageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-10 w-36" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-10 flex-1" />
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-10 w-40" />
      </div>
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

const EMPTY_LIST = {
  data: [] as DepartmentRow[],
  meta: { page: 1, limit: 15, total: 0, totalPages: 1 } as PaginationMeta,
};

export default async function DepartmentsPage() {
  const locale = await getLocale();

  let initialData = EMPTY_LIST;
  let initialFilterDepartments: DepartmentListItem[] = [];

  try {
    const [listRes, optionsRes] = await Promise.all([
      serverApiFetch<ApiResponse<DepartmentResource[]> & { meta: PaginationMeta }>(
        '/admin/departments?page=1&per_page=15&is_active=all&include_children=true&sort_by=created_at&sort_order=desc',
        {},
        locale
      ),
      serverApiFetch<ApiResponse<DepartmentListItem[]>>(
        '/admin/departments?per_page=100&is_active=all',
        {},
        locale
      ),
    ]);

    const rows: DepartmentRow[] = (listRes.data ?? []).map((item) => ({
      ...item,
      children_count: item.children?.length ?? 0,
    }));
    initialData = { data: rows, meta: listRes.meta! };
    initialFilterDepartments = optionsRes.data ?? [];
  } catch {
    // Return empty data — the client will fetch on mount and handle auth errors
  }

  return (
    <Suspense fallback={<DepartmentsPageSkeleton />}>
      <DepartmentsClient
        initialData={initialData}
        initialFilterDepartments={initialFilterDepartments}
      />
    </Suspense>
  );
}
