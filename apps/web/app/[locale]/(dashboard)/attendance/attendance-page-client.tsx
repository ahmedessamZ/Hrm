'use client';

import { Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRouter, usePathname } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { useAttendanceList, useDeleteAttendance } from '@/lib/hooks/dashboard/useAttendance';
import { M21_PERMISSIONS, usePermission } from '@/lib/hooks/usePermission';
import { useUIStore } from '@/stores/ui';
import { ATTENDANCE_MAX_RANGE_DAYS, diffDays, fromYmd, toYmd } from '@/lib/date';
import type { AttendanceFilterState } from '@/lib/api/dashboard/attendance';
import type { AttendanceResource, AdminAttendanceStatsResponse } from '@hrm/types';
import { useTranslations } from 'next-intl';
import { AttendanceFilters } from '@/components/dashboard/attendance/AttendanceFilters';
import { AttendanceStats } from '@/components/dashboard/attendance/AttendanceStats';
import { AttendanceTable } from '@/components/dashboard/attendance/AttendanceTable';
import { AttendanceFormDialog } from '@/components/dashboard/attendance/AttendanceFormDialog';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';

function defaultDateFrom(): string {
  const d = new Date();
  return toYmd(new Date(d.getFullYear(), d.getMonth(), 1));
}

function defaultDateTo(): string {
  return toYmd(new Date());
}

function clampDateTo(dateFrom: string, dateTo: string): string {
  const from = fromYmd(dateFrom);
  const to = fromYmd(dateTo);
  if (diffDays(from, to) <= ATTENDANCE_MAX_RANGE_DAYS) return dateTo;
  const clamped = new Date(from);
  clamped.setDate(clamped.getDate() + ATTENDANCE_MAX_RANGE_DAYS);
  return toYmd(clamped);
}

function parseFiltersFromSearchParams(sp: URLSearchParams): AttendanceFilterState {
  const dateFrom = sp.get('date_from') || defaultDateFrom();
  const dateToRaw = sp.get('date_to') || defaultDateTo();
  const dateTo = clampDateTo(dateFrom, dateToRaw);

  const perPageRaw = Number(sp.get('per_page')) || 20;
  const per_page = [10, 20, 50].includes(perPageRaw) ? perPageRaw : 20;

  return {
    date_from: dateFrom,
    date_to: dateTo,
    employee_id: sp.get('employee_id') || null,
    department_id: sp.get('department_id') || null,
    page: Math.max(1, Number(sp.get('page')) || 1),
    per_page,
    sort_by: (sp.get('sort_by') === 'created_at' ? 'created_at' : 'date') as 'date' | 'created_at',
    sort_order: (sp.get('sort_order') === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc',
  };
}

interface Props {
  initialList: { data: AttendanceResource[]; meta: { page: number; limit: number; total: number; totalPages: number } };
  initialStats: AdminAttendanceStatsResponse | null;
  forbidden?: boolean;
}

export function AttendancePageClient({ initialList, initialStats, forbidden = false }: Props) {
  const t = useTranslations('attendance');
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { can } = usePermission();

  const filters = useMemo(
    () => parseFiltersFromSearchParams(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );

  const updateFilters = (next: Partial<AttendanceFilterState>) => {
    const merged = { ...filters, ...next };
    const sp = new URLSearchParams();
    sp.set('date_from', merged.date_from);
    sp.set('date_to', merged.date_to);
    if (merged.employee_id) sp.set('employee_id', merged.employee_id);
    if (merged.department_id) sp.set('department_id', merged.department_id);
    sp.set('page', String(merged.page));
    sp.set('per_page', String(merged.per_page));
    sp.set('sort_by', merged.sort_by);
    sp.set('sort_order', merged.sort_order);
    router.replace(`${pathname}?${sp.toString()}`);
  };

  const list = useAttendanceList(filters, { enabled: !forbidden });
  const data = list.data?.data ?? initialList.data;
  const meta = list.data?.meta ?? initialList.meta;

  // ─── Form dialog state ────────────────────────────────────────────────
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AttendanceResource | null>(null);

  const openCreate = () => {
    setEditTarget(null);
    setFormOpen(true);
  };
  const openEdit = (row: AttendanceResource) => {
    setEditTarget(row);
    setFormOpen(true);
  };
  const closeForm = () => {
    setFormOpen(false);
    // Defer clearing editTarget until after the dialog animation so the form
    // doesn't flash empty in the closing frame.
    setTimeout(() => setEditTarget(null), 200);
  };

  // ─── Delete state ─────────────────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<AttendanceResource | null>(null);
  const deleteAttendance = useDeleteAttendance();

  function handleDeleteConfirm() {
    if (!deleteTarget) return;
    deleteAttendance.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
  }

  // ─── One-shot 403 toast when the server rendered us in forbidden mode ────
  // The server sets `forbidden` instead of redirecting to `?error=forbidden`
  // (which would loop: client strips, server re-fetches, server 403's again).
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
          <p className="text-muted-foreground text-sm">{t('subtitle', { count: meta.total })}</p>
        </div>
        {can(M21_PERMISSIONS.ATTENDANCE_CREATE) && (
          <Button onClick={openCreate}>
            <Plus className="me-2 h-4 w-4" aria-hidden="true" />
            {t('manual_entry_button')}
          </Button>
        )}
      </header>

      <AttendanceStats initial={initialStats ?? undefined} />

      <AttendanceFilters
        dateFrom={filters.date_from}
        dateTo={filters.date_to}
        employeeId={filters.employee_id}
        departmentId={filters.department_id}
        onChange={(next) =>
          updateFilters({
            date_from: next.dateFrom,
            date_to: next.dateTo,
            employee_id: next.employeeId,
            department_id: next.departmentId,
            page: 1,
          })
        }
      />

      <AttendanceTable
        data={data}
        pageIndex={Math.max(0, filters.page - 1)}
        pageCount={meta.totalPages}
        pageSize={filters.per_page}
        isLoading={list.isLoading}
        isError={list.isError}
        forbidden={forbidden}
        sortBy={filters.sort_by}
        sortOrder={filters.sort_order}
        onSortChange={(sort_by, sort_order) =>
          updateFilters({ sort_by, sort_order, page: 1 })
        }
        onPageChange={(p) => updateFilters({ page: p + 1 })}
        onPageSizeChange={(size) => updateFilters({ per_page: size, page: 1 })}
        onEdit={openEdit}
        onDelete={setDeleteTarget}
      />

      {deleteTarget && (
        <ConfirmDialog
          open
          onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
          title={t('delete_confirm_title')}
          description={t('delete_confirm_description')}
          confirmLabel={t('delete_confirm_label')}
          variant="destructive"
          onConfirm={handleDeleteConfirm}
          isLoading={deleteAttendance.isPending}
        />
      )}

      <AttendanceFormDialog
        open={formOpen}
        onOpenChange={(o) => (o ? setFormOpen(true) : closeForm())}
        defaultValues={editTarget}
      />
    </div>
  );
}
