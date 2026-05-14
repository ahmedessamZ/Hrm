'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useRouter, usePathname } from '@/i18n/navigation';
import { useUIStore } from '@/stores/ui';
import { Button, buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { JobsTable } from '@/components/dashboard/recruitment/JobsTable';
import { JobCategoryDialog } from '@/components/dashboard/recruitment/JobCategoryDialog';
import { PipelineStagesDialog } from '@/components/dashboard/recruitment/PipelineStagesDialog';
import { useJobs, useDepartments, useCategories } from '@/lib/hooks/dashboard/useRecruitment';
import type { JobOpeningListResource, PaginationMeta } from '@hrm/types';
import type { JobFilters } from '@/lib/api/dashboard/recruitment';

interface JobsPageClientProps {
  initialData: JobOpeningListResource[];
  initialMeta: PaginationMeta;
  forbidden?: boolean;
}

export function JobsPageClient({ initialData, initialMeta, forbidden = false }: JobsPageClientProps) {
  const t = useTranslations('recruitment');
  const tCommon = useTranslations('common');
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [stagesDialogOpen, setStagesDialogOpen] = useState(false);
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [debouncedSearch, setDebouncedSearch] = useState(search);

  // 300ms debounce for search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Sync debounced search to URL
  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    if (debouncedSearch) {
      params.set('search', debouncedSearch);
    } else {
      params.delete('search');
    }
    params.delete('page');
    router.replace(`${pathname}?${params.toString()}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const filters: JobFilters = {
    search: debouncedSearch || undefined,
    status: (searchParams.get('status') as JobFilters['status']) || undefined,
    department_id: searchParams.get('department_id') || undefined,
    category_id: searchParams.get('category_id') || undefined,
    page: Number(searchParams.get('page') ?? 1),
    per_page: 15,
  };

  const { data, isLoading, isError } = useJobs(filters, { enabled: !forbidden });
  const { data: departments } = useDepartments();
  const { data: categories } = useCategories();

  // One-shot forbidden toast when the server rendered us in forbidden mode.
  const pushToast = useUIStore((s) => s.pushToast);
  const toastFiredRef = useRef(false);
  useEffect(() => {
    if (!forbidden || toastFiredRef.current) return;
    toastFiredRef.current = true;
    pushToast({ variant: 'error', title: tCommon('errors.forbidden') });
  }, [forbidden, pushToast, tCommon]);

  const jobs = data?.data ?? initialData;
  const meta = data?.meta ?? initialMeta;

  const handleFilterChange = useCallback(
    (partial: Partial<JobFilters>) => {
      const params = new URLSearchParams(searchParams.toString());
      if (partial.status !== undefined) {
        if (partial.status) params.set('status', partial.status);
        else params.delete('status');
      }
      if (partial.department_id !== undefined) {
        if (partial.department_id) params.set('department_id', partial.department_id);
        else params.delete('department_id');
      }
      if (partial.category_id !== undefined) {
        if (partial.category_id) params.set('category_id', partial.category_id);
        else params.delete('category_id');
      }
      if (partial.page) params.set('page', String(partial.page));
      else params.delete('page');
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{t('jobs_title')}</h1>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setCategoryDialogOpen(true)}>
            {t('manage_categories')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setStagesDialogOpen(true)}>
            {t('manage_stages')}
          </Button>
          <Link href="/recruitment/jobs/new" className={buttonVariants()}>
            {t('create_job')}
          </Link>
        </div>
      </div>

      <JobsTable
        jobs={isError || forbidden ? [] : jobs}
        meta={meta}
        isLoading={isLoading}
        isError={isError}
        forbidden={forbidden}
        departments={departments ?? []}
        categories={categories ?? []}
        filters={filters}
        search={search}
        onSearchChange={setSearch}
        onFilterChange={handleFilterChange}
      />

      <JobCategoryDialog open={categoryDialogOpen} onOpenChange={setCategoryDialogOpen} />
      <PipelineStagesDialog open={stagesDialogOpen} onOpenChange={setStagesDialogOpen} />
    </div>
  );
}
