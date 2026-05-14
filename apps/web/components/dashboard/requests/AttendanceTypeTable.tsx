'use client';

import { useState, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Trash2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { AttendanceTypeForm } from './AttendanceTypeForm';
import {
  useAttendanceTypes,
  useCreateAttendanceType,
  useUpdateAttendanceType,
  useDeleteAttendanceType,
} from '@/lib/hooks/dashboard/useRequests';
import type { AttendanceTypeResource } from '@hrm/types';

export function AttendanceTypeTable() {
  const t = useTranslations('requests.attendanceType');
  const tc = useTranslations('common');

  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AttendanceTypeResource | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AttendanceTypeResource | null>(null);

  const { data: types, isLoading } = useAttendanceTypes();
  const createMutation = useCreateAttendanceType();
  const updateMutation = useUpdateAttendanceType();
  const deleteMutation = useDeleteAttendanceType();

  function openCreate() {
    setEditTarget(null);
    setFormOpen(true);
  }

  function openEdit(at: AttendanceTypeResource) {
    setEditTarget(at);
    setFormOpen(true);
  }

  function handleFormSubmit(data: Parameters<typeof createMutation.mutate>[0]) {
    if (editTarget) {
      updateMutation.mutate({ id: editTarget.id, data }, { onSuccess: () => setFormOpen(false) });
    } else {
      createMutation.mutate(data, { onSuccess: () => setFormOpen(false) });
    }
  }

  function handleDelete() {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) });
  }

  const columns = useMemo<ColumnDef<AttendanceTypeResource>[]>(() => [
    {
      accessorKey: 'name',
      header: t('columns.name'),
    },
    {
      id: 'has_limit',
      header: t('columns.has_limit'),
      cell: ({ row }) => (
        <StatusBadge
          status={row.original.has_limit ? 'active' : 'inactive'}
          label={row.original.has_limit ? '✓' : '—'}
        />
      ),
    },
    {
      id: 'requires_approval',
      header: t('columns.requires_approval'),
      cell: ({ row }) => (
        <StatusBadge
          status={row.original.requires_approval ? 'active' : 'inactive'}
          label={row.original.requires_approval ? '✓' : '—'}
        />
      ),
    },
    {
      id: 'status',
      header: t('columns.status'),
      cell: ({ row }) => (
        <StatusBadge
          status={row.original.is_active ? 'active' : 'inactive'}
          label={row.original.is_active ? 'Active' : 'Inactive'}
        />
      ),
    },
    {
      id: 'actions',
      header: t('columns.actions'),
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEdit(row.original)} aria-label="Edit">
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteTarget(row.original)} aria-label="Delete">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ], [t]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">{t('title')}</h2>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('add')}
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={types ?? []}
        isLoading={isLoading}
        emptyMessage={t('no_types')}
      />

      <AttendanceTypeForm
        open={formOpen}
        onOpenChange={setFormOpen}
        defaultValues={editTarget ?? undefined}
        onSubmit={handleFormSubmit}
        isLoading={createMutation.isPending || updateMutation.isPending}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('delete.confirm_title')}
        description={t('delete.confirm_description')}
        confirmLabel={tc('delete')}
        variant="destructive"
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
