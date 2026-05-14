'use client';

import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useRouter, usePathname } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { useDeleteWorkPlan, useWorkPlansList } from '@/lib/hooks/dashboard/useWorkPlans';
import { useUIStore } from '@/stores/ui';
import { M21_PERMISSIONS, usePermission } from '@/lib/hooks/usePermission';
import type { WorkPlanResource, PaginationMeta } from '@hrm/types';
import { WorkPlanTable } from '@/components/dashboard/attendance/WorkPlanTable';

interface Props {
  initial: { data: WorkPlanResource[]; meta: PaginationMeta };
  forbidden?: boolean;
}

export function WorkPlansPageClient({ initial, forbidden = false }: Props) {
  const t = useTranslations('work_plans');
  const tConfirm = useTranslations('work_plans.delete_confirm');
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { can } = usePermission();

  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const perPageRaw = Number(searchParams.get('per_page')) || 20;
  const per_page = [10, 20, 50].includes(perPageRaw) ? perPageRaw : 20;

  const list = useWorkPlansList({ page, per_page });
  const data = list.data?.data ?? initial.data;
  const meta = list.data?.meta ?? initial.meta;

  const [pendingDelete, setPendingDelete] = useState<WorkPlanResource | null>(null);
  const deleteMut = useDeleteWorkPlan();

  const updateQuery = (next: { page?: number; per_page?: number }) => {
    const sp = new URLSearchParams(searchParams.toString());
    if (next.page !== undefined) sp.set('page', String(next.page));
    if (next.per_page !== undefined) sp.set('per_page', String(next.per_page));
    router.replace(`${pathname}?${sp.toString()}`);
  };

  // ─── One-shot 403 toast when the server rendered us in forbidden mode ────
  const pushToast = useUIStore((s) => s.pushToast);
  const tCommonErrors = useTranslations('common.errors');
  const toastFiredRef = useRef(false);
  useEffect(() => {
    if (!forbidden || toastFiredRef.current) return;
    toastFiredRef.current = true;
    pushToast({ variant: 'error', title: tCommonErrors('forbidden') });
  }, [forbidden, pushToast, tCommonErrors]);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('page_title')}</h1>
          <p className="text-muted-foreground text-sm">
            {t('subtitle', { count: meta.total })}
          </p>
        </div>
        {can(M21_PERMISSIONS.WORK_PLANS_CREATE) && (
          <Button onClick={() => router.push('/attendance/work-plans/new')}>
            <Plus className="me-2 h-4 w-4" aria-hidden="true" />
            {t('create_button')}
          </Button>
        )}
      </header>

      <WorkPlanTable
        data={data}
        pageIndex={Math.max(0, page - 1)}
        pageCount={meta.totalPages}
        pageSize={per_page}
        isLoading={list.isLoading}
        onPageChange={(p) => updateQuery({ page: p + 1 })}
        onPageSizeChange={(s) => updateQuery({ per_page: s, page: 1 })}
        onDelete={(row) => setPendingDelete(row)}
      />

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title={tConfirm('title')}
        description={tConfirm('body')}
        confirmLabel={tConfirm('confirm')}
        cancelLabel={tConfirm('cancel')}
        variant="destructive"
        isLoading={deleteMut.isPending}
        onConfirm={() => {
          if (!pendingDelete) return;
          deleteMut.mutate(pendingDelete.id, {
            onSuccess: () => setPendingDelete(null),
            onError: () => setPendingDelete(null),
          });
        }}
      />
    </div>
  );
}
