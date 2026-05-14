'use client';

import { useMemo } from 'react';
import { type ColumnDef, type SortingState, type PaginationState } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { DataTable } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { DepartmentRowActions } from './DepartmentRowActions';
import type { DepartmentRow } from '@/lib/api/dashboard/departments';

interface DepartmentTableProps {
  data: DepartmentRow[];
  pageCount: number;
  pageIndex: number;
  pageSize: number;
  sorting: SortingState;
  isLoading: boolean;
  onPaginationChange: (p: PaginationState) => void;
  onSortingChange: (s: SortingState) => void;
  onRowClick: (row: DepartmentRow) => void;
  onEdit: (row: DepartmentRow) => void;
  onDelete: (row: DepartmentRow) => void;
  onToggleActive: (row: DepartmentRow) => void;
}

export function DepartmentTable({
  data,
  pageCount,
  pageIndex,
  pageSize,
  sorting,
  isLoading,
  onPaginationChange,
  onSortingChange,
  onRowClick,
  onEdit,
  onDelete,
  onToggleActive,
}: DepartmentTableProps) {
  const t = useTranslations('departments');

  const columns = useMemo<ColumnDef<DepartmentRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: t('name'),
        enableSorting: true,
        cell: ({ row }) => (
          <button
            type="button"
            className="text-start font-medium text-primary hover:underline"
            onClick={() => onRowClick(row.original)}
          >
            {row.original.name}
          </button>
        ),
      },
      {
        accessorKey: 'parent',
        header: t('parent'),
        enableSorting: false,
        cell: ({ row }) => row.original.parent?.name ?? '—',
      },
      {
        accessorKey: 'employees_count',
        header: t('employees_count_header'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums">{row.original.employees_count}</span>
        ),
      },
      {
        accessorKey: 'positions_count',
        header: t('positions_count_header'),
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums">{row.original.positions_count}</span>
        ),
      },
      {
        accessorKey: 'is_active',
        header: t('active'),
        enableSorting: false,
        cell: ({ row }) => (
          <StatusBadge
            status={row.original.is_active ? 'active' : 'inactive'}
            label={row.original.is_active ? t('active') : t('inactive')}
          />
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <DepartmentRowActions
            row={row.original}
            onEdit={() => onEdit(row.original)}
            onDelete={() => onDelete(row.original)}
            onToggleActive={() => onToggleActive(row.original)}
          />
        ),
      },
    ],
    [t, onRowClick, onEdit, onDelete, onToggleActive]
  );

  return (
    <DataTable
      columns={columns}
      data={data}
      pageCount={pageCount}
      pageIndex={pageIndex}
      pageSize={pageSize}
      sorting={sorting}
      isLoading={isLoading}
      onPaginationChange={onPaginationChange}
      onSortingChange={onSortingChange}
    />
  );
}
