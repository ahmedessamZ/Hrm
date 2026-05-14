import { getLocale, getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';
import { serverApiFetch } from '@/lib/api/server-fetch';
import type { ApiResponse, JobOpeningResource } from '@hrm/types';
import { JobForm } from '@/components/dashboard/recruitment/JobForm';
import { notFound } from 'next/navigation';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('recruitment');
  return { title: t('form.edit_title') };
}

export default async function EditJobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const locale = await getLocale();

  let job: JobOpeningResource;
  try {
    const res = await serverApiFetch<ApiResponse<JobOpeningResource>>(
      `/admin/recruitment/jobs/${id}`, {}, locale
    );
    if (!res.data) notFound();
    job = res.data;
  } catch {
    notFound();
  }

  const defaultValues = {
    title: job.title,
    department_id: job.department.id,
    position_id: job.position.id,
    job_category_id: job.category?.id,
    work_type: job.work_type,
    work_mode: job.work_mode ?? undefined,
    experience_level: job.experience_level,
    short_description: job.short_description,
    long_description: job.long_description ?? '',
    requirements: job.requirements ?? '',
    benefits: job.benefits ?? '',
    start_date: job.start_date?.slice(0, 10),
    end_date: job.end_date?.slice(0, 10) ?? undefined,
    status: job.status as 'draft' | 'open',
    custom_question_ids: job.custom_questions.map((q) => q.id),
  };

  return <JobForm mode="edit" jobId={id} defaultValues={defaultValues} />;
}
