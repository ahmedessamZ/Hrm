'use client';

import { useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { useUpdateJob, useDeleteJob } from '@/lib/hooks/dashboard/useRecruitment';
import { formatDate } from '@/lib/date';
import { Link } from '@/i18n/navigation';
import type { JobOpeningResource } from '@hrm/types';

interface JobDetailProps {
  job: JobOpeningResource;
}

export function JobDetail({ job }: JobDetailProps) {
  const t = useTranslations('recruitment');
  const locale = useLocale();
  const router = useRouter();
  const updateJob = useUpdateJob();
  const deleteJob = useDeleteJob();

  const [closeConfirm, setCloseConfirm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const isOpen = job.status === 'open';

  function handleCloseReopen() {
    updateJob.mutate(
      { id: job.id, payload: { status: isOpen ? 'closed' : 'open' } },
      { onSuccess: () => setCloseConfirm(false) }
    );
  }

  function handleDelete() {
    deleteJob.mutate(job.id, {
      onSuccess: () => {
        router.push('/recruitment/jobs');
      },
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <CardTitle className="text-xl">{job.title}</CardTitle>
              <StatusBadge
                status={job.status}
                label={t(`status.${job.status}`)}
                colorMap={{ archived: 'bg-muted text-muted-foreground' }}
              />
            </div>
            <p className="text-sm text-muted-foreground">
              {t('job_detail.applications', { count: job.applications_count })}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Link href={`/recruitment/jobs/${job.id}/edit`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              {t('job_detail.edit')}
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCloseConfirm(true)}
            >
              {isOpen ? t('job_detail.close') : t('job_detail.reopen')}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setDeleteConfirm(true)}
            >
              {t('job_detail.delete')}
            </Button>
          </div>
        </div>
      </CardHeader>

      <Separator />

      <CardContent className="pt-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
          {job.category && (
            <>
              <dt className="font-medium text-muted-foreground">{t('job_detail.category')}</dt>
              <dd>{job.category.name}</dd>
            </>
          )}
          <dt className="font-medium text-muted-foreground">{t('job_detail.department')}</dt>
          <dd>{job.department.name}</dd>
          <dt className="font-medium text-muted-foreground">{t('job_detail.position')}</dt>
          <dd>{job.position.name}</dd>
          <dt className="font-medium text-muted-foreground">{t('job_detail.work_type')}</dt>
          <dd className="flex gap-1 flex-wrap">
            <Badge variant="outline" className="text-xs">
              {t(`work_type.${job.work_type}`)}
            </Badge>
            {(['remote', 'onsite', 'hybrid'] as const).includes(job.work_mode as 'remote' | 'onsite' | 'hybrid') && (
              <Badge variant="outline" className="text-xs">
                {t(`work_mode.${job.work_mode}`)}
              </Badge>
            )}
          </dd>
          <dt className="font-medium text-muted-foreground">{t('job_detail.experience')}</dt>
          <dd>{t(`experience.${job.experience_level}`)}</dd>
          <dt className="font-medium text-muted-foreground">{t('job_detail.date_range')}</dt>
          <dd>
            {formatDate(job.start_date, locale)}
            {job.end_date ? ` — ${formatDate(job.end_date, locale)}` : ''}
          </dd>
        </dl>

        {job.short_description && (
          <p className="mt-4 text-sm text-muted-foreground">{job.short_description}</p>
        )}
      </CardContent>

      {/* Close/Reopen confirm */}
      <ConfirmDialog
        open={closeConfirm}
        onOpenChange={setCloseConfirm}
        title={isOpen ? t('close_job.title') : t('reopen_job.title')}
        description={isOpen ? t('close_job.description') : t('reopen_job.description')}
        confirmLabel={isOpen ? t('close_job.confirm') : t('reopen_job.confirm')}
        onConfirm={handleCloseReopen}
        isLoading={updateJob.isPending}
      />

      {/* Delete confirm */}
      <ConfirmDialog
        open={deleteConfirm}
        onOpenChange={setDeleteConfirm}
        title={t('delete_job.title')}
        description={t('delete_job.description')}
        confirmLabel={t('delete_job.confirm')}
        variant="destructive"
        onConfirm={handleDelete}
        isLoading={deleteJob.isPending}
      />
    </Card>
  );
}
