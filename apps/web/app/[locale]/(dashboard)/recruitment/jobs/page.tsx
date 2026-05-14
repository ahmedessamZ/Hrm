import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { ApiError } from '@/lib/api/client';
import type { ApiResponse, JobOpeningListResource, PaginationMeta } from '@hrm/types';
import { JobsPageClient } from './jobs-page-client';
import { Skeleton } from '@/components/ui/skeleton';

export default async function JobsPage() {
  const locale = await getLocale();

  const EMPTY_META: PaginationMeta = { page: 1, limit: 15, total: 0, totalPages: 0 };

  let initialData: JobOpeningListResource[] = [];
  let initialMeta: PaginationMeta = EMPTY_META;
  let forbidden = false;

  try {
    const res = await serverApiFetch<ApiResponse<JobOpeningListResource[]> & { meta: PaginationMeta }>(
      '/admin/recruitment/jobs?page=1&per_page=15',
      {},
      locale
    );
    initialData = res.data ?? [];
    initialMeta = res.meta!;
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) redirect(`/${locale}/login`);
      // 403: render in forbidden mode so the client doesn't re-fetch and
      // surface a generic "Something went wrong" error.
      if (err.status === 403) forbidden = true;
    }
    // Other errors fall through with empty data — client may retry.
  }

  return (
    <Suspense fallback={<JobsPageSkeleton />}>
      <JobsPageClient initialData={initialData} initialMeta={initialMeta} forbidden={forbidden} />
    </Suspense>
  );
}

function JobsPageSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <div className="flex gap-2">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-10 w-36" />
        <Skeleton className="h-10 w-36" />
      </div>
      <Skeleton className="h-96 w-full" />
    </div>
  );
}
