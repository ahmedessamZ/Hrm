'use client';

import { useState, useMemo } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckCircle, XCircle, ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DataTable } from '@/components/shared/DataTable';
import { Pagination } from '@/components/shared/Pagination';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { PaginationState } from '@tanstack/react-table';
import { ApproveRejectDialog, type DialogMode } from './ApproveRejectDialog';
import { useRequests, useApproveRequest, useRejectRequest, useEscalateRequest } from '@/lib/hooks/dashboard/useRequests';
import { formatDate } from '@/lib/date';
import { getInitials } from '@/lib/format';
import type { RequestListItem } from '@hrm/types';
import type { RequestFilters } from '@/lib/api/dashboard/requests';

interface RequestsTableProps {
  filters: RequestFilters;
  onFiltersChange: (f: Partial<RequestFilters>) => void;
}

export function RequestsTable({ filters, onFiltersChange }: RequestsTableProps) {
  const t = useTranslations('requests');
  const tCommon = useTranslations('common');
  const locale = useLocale();

  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 20 });

  const [dialogState, setDialogState] = useState<{
    open: boolean;
    mode: DialogMode;
    request: RequestListItem | null;
  }>({ open: false, mode: 'approve', request: null });

  const { data, isLoading, isError } = useRequests(filters);
  const approveMutation = useApproveRequest();
  const rejectMutation = useRejectRequest();
  const escalateMutation = useEscalateRequest();

  const requests = data?.data ?? [];
  const totalPages = data?.meta?.totalPages ?? 1;
  const currentPage = data?.meta?.page ?? 1;

  function openDialog(mode: DialogMode, request: RequestListItem) {
    setDialogState({ open: true, mode, request });
  }

  function closeDialog() {
    setDialogState((s) => ({ ...s, open: false }));
  }

  function handleConfirm(payload: { notes?: string; rejection_reason?: string; escalated_to?: string }) {
    const { request, mode } = dialogState;
    if (!request) return;

    if (mode === 'approve') {
      approveMutation.mutate({ id: request.id, notes: payload.notes }, { onSuccess: closeDialog });
    } else if (mode === 'reject') {
      rejectMutation.mutate({ id: request.id, rejection_reason: payload.rejection_reason! }, { onSuccess: closeDialog });
    } else {
      escalateMutation.mutate({ id: request.id, escalated_to: payload.escalated_to! }, { onSuccess: closeDialog });
    }
  }

  const isActionLoading =
    approveMutation.isPending || rejectMutation.isPending || escalateMutation.isPending;

  const requestStatusColorMap: Record<string, string> = {
    escalated: 'bg-status-info text-status-info-fg',
    cancelled: 'bg-muted text-muted-foreground',
  };

  const columns = useMemo<ColumnDef<RequestListItem>[]>(() => [
    {
      id: 'employee',
      header: t('columns.employee'),
      cell: ({ row }) => {
        const emp = row.original.employee;
        return (
          <div className="flex items-center gap-2">
            <Avatar className="h-8 w-8 shrink-0">
              <AvatarImage src={emp?.avatar_url ?? undefined} alt={emp?.name ?? ''} />
              <AvatarFallback className="text-xs">{getInitials(emp?.name ?? '?')}</AvatarFallback>
            </Avatar>
            <span className="font-medium text-sm">{emp?.name ?? row.original.employee_id.slice(0, 8)}</span>
          </div>
        );
      },
    },
    {
      id: 'type',
      header: t('columns.type'),
      cell: ({ row }) => (
        <span className="capitalize text-sm">{t(`type.${row.original.type}`)}</span>
      ),
    },
    {
      id: 'date_range',
      header: t('columns.date_range'),
      cell: ({ row }) => {
        const req = row.original;
        if (req.start_date) {
          const end = req.end_date && req.end_date !== req.start_date
            ? ` — ${formatDate(req.end_date, locale)}`
            : '';
          return <span className="text-sm whitespace-nowrap">{formatDate(req.start_date, locale)}{end}</span>;
        }
        if (req.request_date) {
          return <span className="text-sm">{formatDate(req.request_date, locale)}</span>;
        }
        return <span className="text-muted-foreground">—</span>;
      },
    },
    {
      id: 'duration',
      header: t('columns.days'),
      cell: ({ row }) => {
        const req = row.original;
        if (req.total_days != null) return <span>{req.total_days}d</span>;
        if (req.hours != null) return <span>{req.hours}h</span>;
        return <span className="text-muted-foreground">—</span>;
      },
    },
    {
      id: 'reason',
      header: t('columns.reason'),
      cell: ({ row }) => {
        const reason = row.original.reason;
        return (
          <span className="max-w-[200px] truncate block text-sm text-muted-foreground" title={reason}>
            {reason}
          </span>
        );
      },
    },
    {
      id: 'status',
      header: t('columns.status'),
      cell: ({ row }) => {
        const status = row.original.status;
        return (
          <StatusBadge
            status={status}
            colorMap={requestStatusColorMap}
            label={t(`status.${status}`)}
          />
        );
      },
    },
    {
      id: 'created_at',
      header: t('columns.created_at'),
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground whitespace-nowrap">
          {formatDate(row.original.created_at, locale)}
        </span>
      ),
    },
    {
      id: 'actions',
      header: t('columns.actions'),
      cell: ({ row }) => {
        const req = row.original;

        // An escalated request has escalated_to set (may still have status 'pending')
        if (req.escalated_to) {
          return (
            <span className="text-sm text-muted-foreground">{t('status.escalated')}</span>
          );
        }

        if (req.status === 'pending') {
          return (
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1 border-green-600/40 text-green-500 hover:bg-green-600/10"
                onClick={() => openDialog('approve', req)}
              >
                <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {t('actions.approve')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1 border-destructive/40 text-destructive hover:bg-destructive/10"
                onClick={() => openDialog('reject', req)}
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {t('actions.reject')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1"
                onClick={() => openDialog('escalate', req)}
              >
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                {t('actions.escalate')}
              </Button>
            </div>
          );
        }

        if (req.status === 'approved') {
          return (
            <span className="text-sm text-green-500">
              {t('actions.approved_by', { name: req.reviewed_by ?? '—' })}
            </span>
          );
        }

        if (req.status === 'rejected') {
          return (
            <span className="text-sm text-destructive">
              {t('actions.rejected_by', { name: req.reviewed_by ?? '—' })}
            </span>
          );
        }

        return null;
      },
    },
  ], [t, locale]);

  return (
    <>
      <DataTable
        columns={columns}
        data={isError ? [] : requests}
        isLoading={isLoading}
        emptyMessage={isError ? tCommon('errors.generic') : (
          filters.status === 'pending' ? t('no_pending') :
          filters.status === 'approved' ? t('no_approved') :
          filters.status === 'rejected' ? t('no_rejected') :
          t('no_requests')
        )}
      />

      {totalPages > 1 && (
        <Pagination
          pageIndex={currentPage - 1}
          pageCount={totalPages}
          pageSize={pagination.pageSize}
          onPageChange={(idx) => {
            setPagination((s) => ({ ...s, pageIndex: idx }));
            onFiltersChange({ page: idx + 1 });
          }}
          onPageSizeChange={(size) => {
            setPagination({ pageIndex: 0, pageSize: size });
            onFiltersChange({ page: 1, per_page: size });
          }}
        />
      )}

      <ApproveRejectDialog
        open={dialogState.open}
        onOpenChange={(open) => !open && closeDialog()}
        mode={dialogState.mode}
        request={dialogState.request}
        onConfirm={handleConfirm}
        isLoading={isActionLoading}
      />
    </>
  );
}
