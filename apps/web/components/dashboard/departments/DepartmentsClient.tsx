'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { useRouter, usePathname } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DepartmentFilters } from './DepartmentFilters';
import { DepartmentTable } from './DepartmentTable';
import { DepartmentFormDialog } from './DepartmentFormDialog';
import {
  useDepartments,
  useDeleteDepartment,
  useToggleDepartmentActive,
} from '@/lib/hooks/dashboard/useDepartments';
import type { PaginatedResponse } from '@hrm/types';
import type { DepartmentListItem } from '@hrm/types';
import type { DepartmentRow } from '@/lib/api/dashboard/departments';
import type { PaginationState, SortingState } from '@tanstack/react-table';

interface DepartmentsClientProps {
  initialData: PaginatedResponse<DepartmentRow>;
  initialFilterDepartments: DepartmentListItem[];
}

function parseFilters(sp: URLSearchParams) {
  return {
    search: sp.get('search') ?? undefined,
    parent_id: sp.get('parent_id') ?? undefined,
    is_active: (sp.get('is_active') ?? 'all') as 'all' | boolean,
    sort_by: (sp.get('sort_by') ?? 'created_at') as 'name' | 'created_at',
    sort_order: (sp.get('sort_order') ?? 'desc') as 'asc' | 'desc',
    page: Math.max(1, Number(sp.get('page')) || 1),
    per_page: ([10, 20, 50].includes(Number(sp.get('per_page')))
      ? Number(sp.get('per_page'))
      : 15) as number,
  };
}

export function DepartmentsClient({
  initialData,
  initialFilterDepartments,
}: DepartmentsClientProps) {
  const t = useTranslations('departments');
  const tc = useTranslations('common');
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const filters = useMemo(
    () => parseFilters(new URLSearchParams(searchParams.toString())),
    [searchParams]
  );

  const updateFilters = (next: Partial<ReturnType<typeof parseFilters>>) => {
    const merged = { ...filters, ...next };
    const sp = new URLSearchParams();
    if (merged.search) sp.set('search', merged.search);
    if (merged.parent_id) sp.set('parent_id', merged.parent_id);
    if (merged.is_active !== undefined) sp.set('is_active', String(merged.is_active));
    sp.set('sort_by', merged.sort_by);
    sp.set('sort_order', merged.sort_order);
    sp.set('page', String(merged.page));
    sp.set('per_page', String(merged.per_page));
    router.replace(`${pathname}?${sp.toString()}`);
  };

  const listQuery = useDepartments(filters);
  const optionsQuery = useDepartments({ per_page: 100, is_active: 'all' });

  const data = listQuery.data?.data ?? initialData.data;
  const meta = listQuery.data?.meta ?? initialData.meta;
  const allDepartments = optionsQuery.data?.data ?? initialFilterDepartments;

  // ─── Dialog state ──────────────────────────────────────────────────────────
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit'>('create');
  const [editing, setEditing] = useState<DepartmentRow | undefined>(undefined);

  const openCreate = () => {
    setEditing(undefined);
    setDialogMode('create');
    setDialogOpen(true);
  };

  const openEdit = (row: DepartmentRow) => {
    setEditing(row);
    setDialogMode('edit');
    setDialogOpen(true);
  };

  // ─── Confirm-delete state ──────────────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<DepartmentRow | null>(null);
  const deleteMut = useDeleteDepartment();

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    deleteMut.mutate(deleteTarget.id, {
      onSuccess: () => setDeleteTarget(null),
      onError: () => setDeleteTarget(null),
    });
  };

  // ─── Activate / deactivate ─────────────────────────────────────────────────
  const toggleActive = useToggleDepartmentActive();

  const handleToggleActive = (row: DepartmentRow) => {
    toggleActive.mutate({ id: row.id, is_active: !row.is_active });
  };

  // ─── Sorting / pagination ──────────────────────────────────────────────────
  const sorting: SortingState = [{ id: filters.sort_by, desc: filters.sort_order === 'desc' }];

  const handleSortingChange = (s: SortingState) => {
    const first = s[0];
    if (!first) return;
    updateFilters({ sort_by: first.id as 'name' | 'created_at', sort_order: first.desc ? 'desc' : 'asc' });
  };

  const handlePaginationChange = (p: PaginationState) => {
    updateFilters({ page: p.pageIndex + 1, per_page: p.pageSize });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t('title')}</h1>
          <p className="text-muted-foreground">{t('subtitle')}</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="me-2 h-4 w-4" aria-hidden="true" />
          {t('add')}
        </Button>
      </div>

      <DepartmentFilters
        search={filters.search ?? ''}
        onSearchChange={(v) => updateFilters({ search: v || undefined, page: 1 })}
        parentId={filters.parent_id}
        onParentIdChange={(v) => updateFilters({ parent_id: v, page: 1 })}
        status={String(filters.is_active ?? 'all')}
        onStatusChange={(v) => updateFilters({ is_active: v as 'all' | boolean, page: 1 })}
        departments={allDepartments}
        onReset={() => router.replace(pathname)}
      />

      <DepartmentTable
        data={data}
        pageCount={meta.totalPages}
        pageIndex={meta.page - 1}
        pageSize={meta.limit}
        sorting={sorting}
        isLoading={listQuery.isFetching}
        onPaginationChange={handlePaginationChange}
        onSortingChange={handleSortingChange}
        onRowClick={openEdit}
        onEdit={openEdit}
        onDelete={(row) => setDeleteTarget(row)}
        onToggleActive={handleToggleActive}
      />

      <DepartmentFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={dialogMode}
        department={editing}
        allDepartments={allDepartments}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title={t('delete_confirm_title')}
        description={t('delete_confirm_body', { name: deleteTarget?.name ?? '' })}
        confirmLabel={tc('delete')}
        variant="destructive"
        onConfirm={handleDeleteConfirm}
        isLoading={deleteMut.isPending}
      />
    </div>
  );
}
