'use client';

import { useState, useMemo } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { MoreHorizontal } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { buttonVariants } from '@/components/ui/button';
import { EnumSelect, type EnumSelectOption } from '@/components/shared/EnumSelect';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { SearchInput } from '@/components/shared/SearchInput';
import { Pagination } from '@/components/shared/Pagination';
import { DataTable } from '@/components/shared/DataTable';
import { useUpdateJob, useDeleteJob } from '@/lib/hooks/dashboard/useRecruitment';
import { formatDate } from '@/lib/date';
import type { JobOpeningListResource, PaginationMeta, JobStatus } from '@hrm/types';
import type { JobFilters, DepartmentOption } from '@/lib/api/dashboard/recruitment';
import { cn } from '@/lib/utils';

type CategoryOption = { id: string; name: string };

interface JobsTableProps {
  jobs: JobOpeningListResource[];
  meta: PaginationMeta;
  isLoading: boolean;
  isError?: boolean;
  forbidden?: boolean;
  departments: DepartmentOption[];
  categories: CategoryOption[];
  filters: JobFilters;
  search: string;
  onSearchChange: (v: string) => void;
  onFilterChange: (partial: Partial<JobFilters>) => void;
}

export function JobsTable({
  jobs,
  meta,
  isLoading,
  isError,
  forbidden,
  departments,
  categories,
  filters,
  search,
  onSearchChange,
  onFilterChange,
}: JobsTableProps) {
  const t = useTranslations('recruitment');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const updateJob = useUpdateJob();
  const deleteJob = useDeleteJob();

  const [statusConfirm, setStatusConfirm] = useState<{ id: string; currentStatus: JobStatus } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const columns = useMemo<ColumnDef<JobOpeningListResource>[]>(() => [
    {
      accessorKey: 'title',
      header: t('table.col_title'),
      cell: ({ row }) => (
        <Link
          href={`/recruitment/jobs/${row.original.id}`}
          className="font-medium text-primary hover:underline"
        >
          {row.original.title}
        </Link>
      ),
    },
    {
      accessorKey: 'category',
      header: t('table.col_category'),
      cell: ({ row }) => row.original.category?.name ?? '—',
    },
    {
      accessorKey: 'department',
      header: t('table.col_department'),
      cell: ({ row }) => row.original.department.name,
    },
    {
      id: 'work',
      header: t('table.col_work_type'),
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          <Badge variant="outline" className="text-xs">
            {t(`work_type.${row.original.work_type}`)}
          </Badge>
          {(['remote', 'onsite', 'hybrid'] as const).includes(row.original.work_mode as 'remote' | 'onsite' | 'hybrid') && (
            <Badge variant="outline" className="text-xs">
              {t(`work_mode.${row.original.work_mode}`)}
            </Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'experience_level',
      header: t('table.col_experience'),
      cell: ({ row }) => t(`experience.${row.original.experience_level}`),
    },
    {
      accessorKey: 'status',
      header: t('table.col_status'),
      cell: ({ row }) => (
        <StatusBadge
          status={row.original.status}
          label={t(`status.${row.original.status}`)}
          colorMap={{ archived: 'bg-muted text-muted-foreground' }}
        />
      ),
    },
    {
      accessorKey: 'applications_count',
      header: t('table.col_applications'),
      cell: ({ row }) => (
        <Link href={`/recruitment/jobs/${row.original.id}`} className="hover:underline">
          {row.original.applications_count}
        </Link>
      ),
    },
    {
      id: 'date_range',
      header: t('table.col_date_range'),
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {formatDate(row.original.start_date, locale)}
          {row.original.end_date ? ` — ${formatDate(row.original.end_date, locale)}` : ''}
        </span>
      ),
    },
    {
      id: 'actions',
      header: t('table.col_actions'),
      cell: ({ row }) => {
        const job = row.original;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }))}
              aria-label={t('actions.more')}
            >
              <MoreHorizontal className="h-4 w-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => router.push(`/recruitment/jobs/${job.id}`)}>
                {t('actions.view')}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push(`/recruitment/jobs/${job.id}/edit`)}>
                {t('actions.edit')}
              </DropdownMenuItem>
              {job.status !== 'archived' && (
                <DropdownMenuItem
                  onClick={() => setStatusConfirm({ id: job.id, currentStatus: job.status })}
                >
                  {job.status === 'draft' && t('actions.publish')}
                  {job.status === 'open' && t('actions.close')}
                  {job.status === 'closed' && t('actions.reopen')}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setDeleteConfirm(job.id)}
              >
                {t('actions.delete')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ], [t, locale, router]);

  const statusOptions: EnumSelectOption[] = [
    { value: 'open', label: t('status.open') },
    { value: 'closed', label: t('status.closed') },
    { value: 'draft', label: t('status.draft') },
    { value: 'archived', label: t('status.archived') },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-64">
          <SearchInput
            value={search}
            onChange={onSearchChange}
            placeholder={t('filters.search_placeholder')}
          />
        </div>
        <EnumSelect
          value={filters.status}
          onChange={(v) => onFilterChange({ status: v as JobStatus | undefined })}
          options={statusOptions}
          placeholder={t('status.all')}
          allLabel={t('status.all')}
          className="w-40"
        />
        <EnumSelect
          value={filters.department_id}
          onChange={(v) => onFilterChange({ department_id: v })}
          options={departments.map((d) => ({ value: d.id, label: d.name }))}
          placeholder={t('filters.all_departments')}
          allLabel={t('filters.all_departments')}
          className="w-44"
        />
        <EnumSelect
          value={filters.category_id}
          onChange={(v) => onFilterChange({ category_id: v })}
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
          placeholder={t('filters.all_categories')}
          allLabel={t('filters.all_categories')}
          className="w-44"
        />
      </div>

      <DataTable
        columns={columns}
        data={jobs}
        isLoading={isLoading}
        emptyMessage={
          forbidden
            ? tCommon('errors.forbidden')
            : isError
              ? tCommon('errors.generic')
              : t('table.no_jobs')
        }
      />

      {meta.totalPages > 1 && (
        <Pagination
          pageIndex={meta.page - 1}
          pageCount={meta.totalPages}
          pageSize={15}
          onPageChange={(p) => onFilterChange({ page: p + 1 })}
          onPageSizeChange={() => {}}
        />
      )}

      {statusConfirm && (() => {
        const { id, currentStatus } = statusConfirm;
        const newStatus: JobStatus = currentStatus === 'closed' ? 'open' : currentStatus === 'draft' ? 'open' : 'closed';
        const title = currentStatus === 'draft' ? t('publish_job.title') : currentStatus === 'closed' ? t('reopen_job.title') : t('close_job.title');
        const description = currentStatus === 'draft' ? t('publish_job.description') : currentStatus === 'closed' ? t('reopen_job.description') : t('close_job.description');
        const confirmLabel = currentStatus === 'draft' ? t('publish_job.confirm') : currentStatus === 'closed' ? t('reopen_job.confirm') : t('close_job.confirm');
        return (
          <ConfirmDialog
            open
            onOpenChange={(o) => { if (!o) setStatusConfirm(null); }}
            title={title}
            description={description}
            confirmLabel={confirmLabel}
            onConfirm={() => {
              updateJob.mutate(
                { id, payload: { status: newStatus } },
                { onSettled: () => setStatusConfirm(null) }
              );
            }}
            isLoading={updateJob.isPending}
          />
        );
      })()}

      {deleteConfirm && (
        <ConfirmDialog
          open
          onOpenChange={(o) => { if (!o) setDeleteConfirm(null); }}
          title={t('delete_job.title')}
          description={t('delete_job.description')}
          confirmLabel={t('delete_job.confirm')}
          variant="destructive"
          onConfirm={() => {
            deleteJob.mutate(deleteConfirm, { onSettled: () => setDeleteConfirm(null) });
          }}
          isLoading={deleteJob.isPending}
        />
      )}
    </div>
  );
}
