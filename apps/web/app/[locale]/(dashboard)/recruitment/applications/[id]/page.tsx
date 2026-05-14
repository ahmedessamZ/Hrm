import { getLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { serverApiFetch } from '@/lib/api/server-fetch';
import type { ApiResponse } from '@hrm/types';
import type { JobApplicationResource, JobStageResource } from '@hrm/types';
import { ApplicationDetail } from '@/components/dashboard/recruitment/ApplicationDetail';

export default async function ApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const locale = await getLocale();

  const [appResult, stagesResult] = await Promise.allSettled([
    serverApiFetch<ApiResponse<JobApplicationResource>>(`/admin/recruitment/applications/${id}`, {}, locale),
    serverApiFetch<ApiResponse<JobStageResource[]>>('/admin/recruitment/stages', {}, locale),
  ]);

  if (appResult.status === 'rejected') {
    notFound();
  }

  const application = appResult.value.data!;
  const allStages = stagesResult.status === 'fulfilled' ? (stagesResult.value.data ?? []) : [];

  return <ApplicationDetail application={application} allStages={allStages} />;
}
