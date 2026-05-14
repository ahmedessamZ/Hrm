import { Suspense } from 'react';
import { getLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { serverApiFetch } from '@/lib/api/server-fetch';
import type { ApiResponse, PaginationMeta } from '@hrm/types';
import type { JobOpeningResource, JobStageResource, JobApplicationListResource } from '@hrm/types';
import { JobDetail } from '@/components/dashboard/recruitment/JobDetail';
import { ApplicationKanban } from '@/components/dashboard/recruitment/ApplicationKanban';
import { Skeleton } from '@/components/ui/skeleton';

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const locale = await getLocale();

  const [jobResult, stagesResult, applicationsResult] = await Promise.allSettled([
    serverApiFetch<ApiResponse<JobOpeningResource>>(`/admin/recruitment/jobs/${id}`, {}, locale),
    serverApiFetch<ApiResponse<JobStageResource[]>>('/admin/recruitment/stages', {}, locale),
    serverApiFetch<ApiResponse<JobApplicationListResource[]> & { meta: PaginationMeta }>(
      `/admin/recruitment/jobs/${id}/applications?per_page=100`, {}, locale
    ),
  ]);

  if (jobResult.status === 'rejected') {
    notFound();
  }

  const job = jobResult.value.data!;
  const stages = stagesResult.status === 'fulfilled' ? (stagesResult.value.data ?? []) : [];
  const applications =
    applicationsResult.status === 'fulfilled' ? (applicationsResult.value.data ?? []) : [];

  return (
    <div className="space-y-6">
      <Suspense fallback={<Skeleton className="h-48 w-full rounded-lg" />}>
        <JobDetail job={job} />
      </Suspense>

      <Suspense
        fallback={
          <div className="flex gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-96 w-72 shrink-0 rounded-lg" />
            ))}
          </div>
        }
      >
        <ApplicationKanban stages={stages} applications={applications} jobId={id} />
      </Suspense>
    </div>
  );
}
