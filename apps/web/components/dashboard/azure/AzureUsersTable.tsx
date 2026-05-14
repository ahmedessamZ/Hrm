'use client';

import { useTranslations } from 'next-intl';
import { ShieldOff } from 'lucide-react';
import type { AzureUserMappingResponse } from '@hrm/types';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import { Link } from '@/i18n/navigation';
import { DataTable } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import type { ColumnDef } from '@tanstack/react-table';
import type { PaginationState } from '@tanstack/react-table';

interface Props {
  data: AzureUserMappingResponse[];
  total: number;
  page: number;
  onPageChange: (page: number) => void;
  onDeactivate: (user: AzureUserMappingResponse) => void;
}

export function AzureUsersTable({ data, total, page, onPageChange, onDeactivate }: Props) {
  const t = useTranslations('azure');
  const { can } = usePermission();
  const canManage = can(PERMISSIONS.AZURE_USERS_MANAGE);

  const columns: ColumnDef<AzureUserMappingResponse>[] = [
    {
      accessorKey: 'azure_upn',
      header: t('columns.upn'),
      cell: ({ row }) => (
        <Link
          href={`/azure/${row.original.id}`}
          className="text-primary hover:underline font-medium"
        >
          {row.original.azure_upn}
        </Link>
      ),
    },
    {
      accessorKey: 'display_name',
      header: t('columns.displayName'),
    },
    {
      accessorKey: 'account_enabled',
      header: t('columns.status'),
      cell: ({ row }) => {
        const s = row.original.account_enabled ? 'active' : 'inactive';
        return <StatusBadge status={s} label={t(`status.${s}`)} />;
      },
    },
    {
      accessorKey: 'license_count',
      header: t('columns.licenses'),
    },
    {
      accessorKey: 'employee.department',
      header: t('columns.department'),
      cell: ({ row }) => row.original.employee?.department ?? '—',
    },
    {
      id: 'actions',
      header: t('columns.actions'),
      cell: ({ row }) =>
        canManage ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDeactivate(row.original)}
            disabled={!row.original.account_enabled}
            aria-label={t('deactivateUser')}
          >
            <ShieldOff className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : null,
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={data}
      pageCount={Math.ceil(total / 20)}
      pageIndex={page - 1}
      onPaginationChange={(pagination: PaginationState) => onPageChange(pagination.pageIndex + 1)}
    />
  );
}
