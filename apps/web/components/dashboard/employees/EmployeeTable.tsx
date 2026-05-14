'use client';

import { useState, useMemo } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import type { ColumnDef, SortingState, PaginationState } from '@tanstack/react-table';
import { MoreHorizontal, Pencil, Eye, UserCheck, UserX, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DataTable } from '@/components/shared/DataTable';
import { Pagination } from '@/components/shared/Pagination';
import { SearchInput } from '@/components/shared/SearchInput';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { EmployeeFilters } from './EmployeeFilters';
import type { EmployeeFilterState } from './EmployeeFilters';
import { EmployeeImportDialog } from './EmployeeImportDialog';
import { useEmployees, useDepartments, useDeleteEmployee, useStatusToggle } from '@/lib/hooks/dashboard/useEmployees';
import { useUIStore } from '@/stores/ui';
import { getInitials } from '@/lib/format';
import { formatDate } from '@/lib/date';
import { EmployeeStatus } from '@hrm/types';
import type { EmployeeListResource } from '@hrm/types';

export function EmployeeTable() {
  const t = useTranslations('employees');
  const locale = useLocale();
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<EmployeeFilterState>({
    department_id: undefined,
    status: undefined,
    level: undefined,
  });
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [sorting, setSorting] = useState<SortingState>([]);

  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeListResource | null>(null);
  const [statusTarget, setStatusTarget] = useState<{
    employee: EmployeeListResource;
    action: 'activate' | 'deactivate';
  } | null>(null);

  const sortBy = sorting[0]?.id;
  const sortOrder = sorting[0] ? (sorting[0].desc ? 'desc' : 'asc') : undefined;

  const { data, isLoading } = useEmployees({
    search: search || undefined,
    department_id: filters.department_id,
    status: filters.status,
    level: filters.level,
    sort_by: sortBy,
    sort_order: sortOrder,
    page: pagination.pageIndex + 1,
    per_page: pagination.pageSize,
  });

  const { data: departmentsData, isLoading: depsLoading } = useDepartments();
  const deleteMutation = useDeleteEmployee();
  const statusMutation = useStatusToggle();
  const pushToast = useUIStore((s) => s.pushToast);

  const employees = data?.data ?? [];
  const totalPages = data?.meta?.totalPages ?? 1;

  const columns = useMemo<ColumnDef<EmployeeListResource>[]>(() => [
    {
      id: 'avatar',
      header: '',
      cell: ({ row }) => {
        const emp = row.original;
        return (
          <Avatar className="h-10 w-10">
            <AvatarImage src={emp.avatar?.url ?? undefined} alt={emp.name} />
            <AvatarFallback className="text-xs">{getInitials(emp.name)}</AvatarFallback>
          </Avatar>
        );
      },
      enableSorting: false,
    },
    {
      accessorKey: 'name',
      header: t('columns.name'),
      enableSorting: true,
      cell: ({ row }) => (
        <span className="font-medium">{row.original.name}</span>
      ),
    },
    {
      accessorKey: 'employee_id',
      header: t('columns.employee_id'),
      enableSorting: false,
      cell: ({ row }) => (
        <span className="font-mono text-sm text-muted-foreground">{row.original.employee_id}</span>
      ),
    },
    {
      id: 'department',
      header: t('columns.department'),
      enableSorting: false,
      cell: ({ row }) => row.original.department?.name ?? '—',
    },
    {
      id: 'position',
      header: t('columns.position'),
      enableSorting: false,
      cell: ({ row }) => row.original.position?.name ?? '—',
    },
    {
      accessorKey: 'status',
      header: t('columns.status'),
      enableSorting: false,
      cell: ({ row }) => (
        <StatusBadge
          status={row.original.status}
          label={t(`status.${row.original.status}`)}
        />
      ),
    },
    {
      accessorKey: 'company_date_of_joining',
      header: t('columns.joining_date'),
      enableSorting: true,
      cell: ({ row }) => formatDate(row.original.company_date_of_joining, locale),
    },
    {
      id: 'actions',
      header: t('columns.actions'),
      enableSorting: false,
      cell: ({ row }) => {
        const emp = row.original;
        const isActive = emp.status === 'active' || emp.status === 'probation';
        return (
          <div onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={t('actions.more')}
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <MoreHorizontal className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() => router.push(`/employees/${emp.id}`)}
                >
                  <Eye className="me-2 h-4 w-4" />
                  {t('actions.view')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => router.push(`/employees/${emp.id}/edit`)}
                >
                  <Pencil className="me-2 h-4 w-4" />
                  {t('actions.edit')}
                </DropdownMenuItem>
                {isActive ? (
                  <DropdownMenuItem
                    onClick={() => setStatusTarget({ employee: emp, action: 'deactivate' })}
                  >
                    <UserX className="me-2 h-4 w-4" />
                    {t('actions.deactivate')}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    onClick={() => setStatusTarget({ employee: emp, action: 'activate' })}
                  >
                    <UserCheck className="me-2 h-4 w-4" />
                    {t('actions.activate')}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => setDeleteTarget(emp)}
                >
                  <Trash2 className="me-2 h-4 w-4" />
                  {t('actions.delete')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ], [t, locale, router, setStatusTarget, setDeleteTarget]);

  const handleRowClick = (employee: EmployeeListResource) => {
    router.push(`/employees/${employee.id}`);
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget.id, {
      onSuccess: () => setDeleteTarget(null),
    });
  };

  const handleStatusChange = () => {
    if (!statusTarget) return;
    const newStatus =
      statusTarget.action === 'activate' ? EmployeeStatus.Active : EmployeeStatus.Inactive;
    const action = statusTarget.action;
    statusMutation.mutate(
      { id: statusTarget.employee.id, status: newStatus },
      {
        onSuccess: () => {
          setStatusTarget(null);
          pushToast({
            variant: 'success',
            title: action === 'deactivate' ? t('deactivate.success') : t('activate.success'),
          });
        },
        onError: () => {
          pushToast({
            variant: 'error',
            title: action === 'deactivate' ? t('deactivate.error') : t('activate.error'),
          });
        },
      }
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-64 flex-1">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPagination((p) => ({ ...p, pageIndex: 0 }));
            }}
            placeholder={t('search_placeholder')}
          />
        </div>
        <EmployeeFilters
          filters={filters}
          onFilterChange={(f) => {
            setFilters(f);
            setPagination((p) => ({ ...p, pageIndex: 0 }));
          }}
          departments={departmentsData ?? []}
          isLoading={depsLoading}
        />
        <div className="flex gap-2 ms-auto">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            {t('import')}
          </Button>
          <Button onClick={() => router.push('/employees/new')}>
            {t('add_employee')}
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={employees}
        isLoading={isLoading}
        pageIndex={pagination.pageIndex}
        pageSize={pagination.pageSize}
        pageCount={totalPages}
        sorting={sorting}
        onPaginationChange={setPagination}
        onSortingChange={setSorting}
        emptyMessage={t('no_employees')}
        onRowClick={handleRowClick}
      />

      <Pagination
        pageIndex={pagination.pageIndex}
        pageCount={totalPages}
        pageSize={pagination.pageSize}
        onPageChange={(page) => setPagination((p) => ({ ...p, pageIndex: page }))}
        onPageSizeChange={(size) =>
          setPagination({ pageIndex: 0, pageSize: size })
        }
      />

      <EmployeeImportDialog open={importOpen} onOpenChange={setImportOpen} />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={t('delete.confirm_title')}
        description={t('delete.confirm_description')}
        variant="destructive"
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />

      <ConfirmDialog
        open={!!statusTarget}
        onOpenChange={(o) => !o && setStatusTarget(null)}
        title={
          statusTarget?.action === 'deactivate'
            ? t('deactivate.confirm_title')
            : t('activate.confirm_title')
        }
        description={
          statusTarget?.action === 'deactivate'
            ? t('deactivate.confirm_description')
            : t('activate.confirm_description')
        }
        onConfirm={handleStatusChange}
        isLoading={statusMutation.isPending}
      />
    </div>
  );
}
