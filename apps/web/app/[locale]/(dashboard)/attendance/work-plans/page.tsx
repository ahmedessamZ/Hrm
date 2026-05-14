import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { ApiError } from '@/lib/api/client';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { Skeleton } from '@/components/ui/skeleton';
import { WorkPlansPageClient } from './work-plans-page-client';
import type {
  ApiResponse,
  PaginationMeta,
  WorkPlanResource,
} from '@hrm/types';

function WorkPlansPageSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const EMPTY_LIST: { data: WorkPlanResource[]; meta: PaginationMeta } = {
  data: [],
  meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
};

export default async function WorkPlansPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  const sp = await searchParams;

  const page = Math.max(1, Number((sp.page as string) || 1));
  const perPageRaw = Number((sp.per_page as string) || 20);
  const perPage = [10, 20, 50].includes(perPageRaw) ? perPageRaw : 20;

  const qs = new URLSearchParams();
  qs.set('page', String(page));
  qs.set('per_page', String(perPage));

  let initial: { data: WorkPlanResource[]; meta: PaginationMeta };

  try {
    const res = await serverApiFetch<ApiResponse<WorkPlanResource[]> & { meta: PaginationMeta }>(
      `/admin/work-plans?${qs}`,
      {},
      locale,
    );
    initial = { data: res.data ?? [], meta: res.meta! };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) redirect(`/${locale}/login`);
      // Render in-place forbidden state instead of redirecting to
      // `?error=forbidden` — that pattern loops when the user lacks VIEW.
      if (err.status === 403) {
        return (
          <Suspense fallback={<WorkPlansPageSkeleton />}>
            <WorkPlansPageClient initial={EMPTY_LIST} forbidden />
          </Suspense>
        );
      }
    }
    throw err;
  }

  return (
    <Suspense fallback={<WorkPlansPageSkeleton />}>
      <WorkPlansPageClient initial={initial} />
    </Suspense>
  );
}
