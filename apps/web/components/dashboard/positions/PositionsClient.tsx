'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { useRouter, usePathname } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { PositionFilters } from './PositionFilters';
import { PositionList } from './PositionList';
import { PositionFormDialog } from './PositionFormDialog';
import { usePositions, useDeletePosition, useTogglePositionActive } from '@/lib/hooks/dashboard/usePositions';
import { useDepartments } from '@/lib/hooks/dashboard/useDepartments';
import type { PaginatedResponse, DepartmentListItem, PositionResource } from '@hrm/types';

interface PositionsClientProps {
  initialData: PaginatedResponse<PositionResource>;
  initialDepartments: DepartmentListItem[];
}

function parseFilters(sp: URLSearchParams) {
  return {
    search: sp.get('search') ?? undefined,
    department_id: sp.get('department_id') ?? undefined,
    is_active: (sp.get('is_active') ?? 'all') as 'all' | boolean,
    page: Math.max(1, Number(sp.get('page')) || 1),
    per_page: 100 as number,
  };
}

export function PositionsClient({ initialData, initialDepartments }: PositionsClientProps) {
  const t = useTranslations('positions');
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
    if (merged.department_id) sp.set('department_id', merged.department_id);
    if (merged.is_active !== undefined) sp.set('is_active', String(merged.is_active));
    sp.set('page', String(merged.page));
    router.replace(`${pathname}?${sp.toString()}`);
  };

  const positionsQuery = usePositions(filters);
  const departmentsQuery = useDepartments({ per_page: 100, is_active: 'all' });

  const data = positionsQuery.data?.data ?? initialData.data;
  const allDepartments = departmentsQuery.data?.data ?? initialDepartments;

  // ─── Dialog state ──────────────────────────────────────────────────────────
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'create' | 'edit'>('create');
  const [editing, setEditing] = useState<PositionResource | undefined>(undefined);

  const openCreate = () => {
    setEditing(undefined);
    setDialogMode('create');
    setDialogOpen(true);
  };

  const openEdit = (pos: PositionResource) => {
    setEditing(pos);
    setDialogMode('edit');
    setDialogOpen(true);
  };

  // ─── Confirm-delete state ──────────────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<PositionResource | null>(null);
  const deleteMut = useDeletePosition();

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    deleteMut.mutate(deleteTarget.id, {
      onSuccess: () => setDeleteTarget(null),
      onError: () => setDeleteTarget(null),
    });
  };

  // ─── Activate / deactivate ─────────────────────────────────────────────────
  const toggleActive = useTogglePositionActive();

  const handleToggleActive = (pos: PositionResource) => {
    toggleActive.mutate({ id: pos.id, is_active: !pos.is_active });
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

      <PositionFilters
        search={filters.search ?? ''}
        onSearchChange={(v) => updateFilters({ search: v || undefined, page: 1 })}
        departmentId={filters.department_id}
        onDepartmentIdChange={(v) => updateFilters({ department_id: v, page: 1 })}
        status={String(filters.is_active ?? 'all')}
        onStatusChange={(v) => updateFilters({ is_active: v as 'all' | boolean, page: 1 })}
        departments={allDepartments}
        onReset={() => router.replace(pathname)}
      />

      <PositionList
        data={data}
        isLoading={positionsQuery.isFetching}
        onEdit={openEdit}
        onDelete={(pos) => setDeleteTarget(pos)}
        onToggleActive={handleToggleActive}
        onAddPosition={openCreate}
      />

      <PositionFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={dialogMode}
        position={editing}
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
