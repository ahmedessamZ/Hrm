'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { ColumnDef, SortingState, PaginationState } from '@tanstack/react-table';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DataTable } from '@/components/shared/DataTable';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { Pagination } from '@/components/shared/Pagination';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { MedicalRecordMobileCard } from './MedicalRecordMobileCard';
import { useMedicalRecords } from '@/lib/hooks/dashboard/useMedicalRecords';
import type { MedicalRecordFilters } from '@/lib/api/dashboard/medical-records';
import { formatDate } from '@/lib/date';
import { formatCurrency } from '@/lib/format';
import type { MedicalRecordResource, PaginatedResponse } from '@hrm/types';

const VALID_SORT: ReadonlySet<string> = new Set([
  'created_at',
  'annual_cost',
  'monthly_cost',
  'activation_date',
]);

interface Props {
  filters: MedicalRecordFilters;
  onFiltersChange: (next: MedicalRecordFilters) => void;
  onEdit: (record: MedicalRecordResource) => void;
  onDelete: (record: MedicalRecordResource) => void;
  /**
   * Pre-fetched first page from the server component. Seeds TanStack Query's
   * cache so the table renders filled on first paint. Ignored once filters change.
   */
  initialList?: PaginatedResponse<MedicalRecordResource>;
  /** Initial filter snapshot — used to decide when seeding remains valid. */
  initialFilters?: MedicalRecordFilters;
}

export function MedicalRecordTable({
  filters,
  onFiltersChange,
  onEdit,
  onDelete,
  initialList,
  initialFilters,
}: Props) {
  const t = useTranslations('medicalInsurance');
  const tStatus = useTranslations('medicalInsurance.status');
  const tRelation = useTranslations('medicalInsurance.relation');
  const tActions = useTranslations('medicalInsurance.actions');
  const locale = useLocale();

  const sorting: SortingState = filters.sort_by
    ? [{ id: filters.sort_by, desc: filters.sort_order === 'desc' }]
    : [];

  const pagination: PaginationState = {
    pageIndex: (filters.page ?? 1) - 1,
    pageSize: filters.limit ?? 15,
  };

  // Seed only if the active filters still match the server-rendered ones.
  const seed =
    initialList &&
    initialFilters &&
    JSON.stringify(filters) === JSON.stringify(initialFilters)
      ? initialList
      : undefined;

  const { data, isLoading } = useMedicalRecords(filters, seed);

  const records = data?.data ?? [];
  const totalPages = data?.meta?.totalPages ?? 1;

  const handleSortingChange: React.Dispatch<React.SetStateAction<SortingState>> = (
    updater,
  ) => {
    const next = typeof updater === 'function' ? updater(sorting) : updater;
    const first = next[0];
    onFiltersChange({
      ...filters,
      sort_by: VALID_SORT.has(first?.id ?? '')
        ? (first!.id as MedicalRecordFilters['sort_by'])
        : undefined,
      sort_order: first ? (first.desc ? 'desc' : 'asc') : undefined,
      page: 1,
    });
  };

  const handlePaginationChange: React.Dispatch<React.SetStateAction<PaginationState>> = (
    updater,
  ) => {
    const next = typeof updater === 'function' ? updater(pagination) : updater;
    onFiltersChange({
      ...filters,
      page: next.pageIndex + 1,
      limit: next.pageSize,
    });
  };

  const columns = useMemo<ColumnDef<MedicalRecordResource>[]>(
    () => [
      {
        id: 'employee',
        header: t('columns.employee'),
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span className="font-medium">{row.original.employee.name}</span>
            <span className="text-muted-foreground font-mono text-xs">
              {row.original.employee.employee_id}
            </span>
          </div>
        ),
      },
      {
        id: 'relation',
        header: t('columns.relation'),
        cell: ({ row }) => (
          <span className="border-border bg-muted text-muted-foreground inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium">
            {tRelation(row.original.insurance_relation)}
          </span>
        ),
      },
      {
        id: 'status',
        header: t('columns.status'),
        cell: ({ row }) => (
          <StatusBadge
            status={row.original.insurance_status}
            label={tStatus(row.original.insurance_status)}
          />
        ),
      },
      {
        id: 'insurance_number',
        header: t('columns.insuranceNumber'),
        cell: ({ row }) =>
          row.original.insurance_number ? (
            <span className="font-mono text-xs">
              {row.original.insurance_number}
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: 'annual_cost',
        header: t('columns.annualCost'),
        enableSorting: true,
        cell: ({ row }) => (
          <span className="font-medium">
            {formatCurrency(Number(row.original.annual_cost), locale, 'EGP')}
          </span>
        ),
      },
      {
        id: 'monthly_cost',
        header: t('columns.monthlyCost'),
        enableSorting: true,
        cell: ({ row }) => (
          <span>
            {formatCurrency(Number(row.original.monthly_cost), locale, 'EGP')}
          </span>
        ),
      },
      {
        id: 'activation_date',
        header: t('columns.activationDate'),
        enableSorting: true,
        cell: ({ row }) =>
          row.original.activation_date
            ? formatDate(row.original.activation_date, locale)
            : '—',
      },
      {
        id: 'actions',
        header: t('columns.actions'),
        cell: ({ row }) => {
          const record = row.original;
          return (
            <DropdownMenu>
              {/*
                `render={<Button .../>}` is the Base UI v2 composition API
                (https://base-ui.com/react/handbook/composition). The
                `MenuPrimitive.Trigger` from `@base-ui/react/menu` does NOT
                accept Radix-style `asChild`. Matches the M21 / M24 pattern.
              */}
              <DropdownMenuTrigger
                onClick={(e) => e.stopPropagation()}
                aria-label={tActions('openMenu')}
                render={<Button variant="ghost" size="icon" />}
              >
                <MoreHorizontal className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(record);
                  }}
                >
                  <Pencil className="me-2 h-4 w-4" />
                  {tActions('edit')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(record);
                  }}
                  className="text-destructive"
                >
                  <Trash2 className="me-2 h-4 w-4" />
                  {tActions('delete')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    [t, tStatus, tRelation, tActions, locale, onEdit, onDelete],
  );

  return (
    <div className="space-y-4">
      {/* Mobile card list — visible <md */}
      <div className="md:hidden">
        {isLoading ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner />
          </div>
        ) : records.length === 0 ? (
          <div className="text-muted-foreground py-8 text-center text-sm">
            {t('noRecords')}
          </div>
        ) : (
          <ul className="space-y-2">
            {records.map((r) => (
              <li key={r.id}>
                <MedicalRecordMobileCard
                  record={r}
                  onEdit={() => onEdit(r)}
                  onDelete={() => onDelete(r)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Desktop table — visible md+ */}
      <div className="hidden md:block">
        <DataTable
          columns={columns}
          data={records}
          pageCount={totalPages}
          pageIndex={pagination.pageIndex}
          pageSize={pagination.pageSize}
          sorting={sorting}
          onPaginationChange={handlePaginationChange}
          onSortingChange={handleSortingChange}
          onRowClick={(row) => onEdit(row)}
          isLoading={isLoading}
          emptyMessage={t('noRecords')}
        />
      </div>

      <Pagination
        pageIndex={pagination.pageIndex}
        pageCount={totalPages}
        pageSize={pagination.pageSize}
        onPageChange={(page) =>
          onFiltersChange({ ...filters, page: page + 1 })
        }
        onPageSizeChange={(size) =>
          onFiltersChange({ ...filters, page: 1, limit: size })
        }
      />
    </div>
  );
}
