'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useLocale } from 'next-intl';
import { Plus } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { usePortalMyRequests, usePortalCancelRequest } from '@/lib/hooks/portal/usePortalLeaves';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import { Button, buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatDate } from '@/lib/date';
import { cn } from '@/lib/utils';
import type { RequestListItem } from '@/lib/api/portal/leaves';
import { STATUS_VARIANT } from './statusVariant';

type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected' | 'cancelled';

function RequestCard({ request }: { request: RequestListItem }) {
  const t = useTranslations('portalRequests');
  const locale = useLocale();
  const pushToast = useUIStore((s) => s.pushToast);
  const cancel = usePortalCancelRequest();

  const canCancel = request.status === 'pending' || request.status === 'escalated';

  async function handleCancel() {
    try {
      await cancel.mutateAsync(request.id);
      pushToast({ variant: 'success', title: t('cancelSuccess') });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t('cancelError');
      pushToast({ variant: 'error', title: msg });
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <Link href={`/portal/requests/${request.id}`} className="block space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-medium">
              {request.type === 'vacation' ? t('vacation') : t('attendance')}
            </p>
            {request.start_date && request.end_date && (
              <p className="text-xs text-muted-foreground mt-0.5">
                {t('from')} {formatDate(request.start_date, locale)} {t('to')} {formatDate(request.end_date, locale)}
              </p>
            )}
            {request.request_date && (
              <p className="text-xs text-muted-foreground mt-0.5">
                {t('on')} {formatDate(request.request_date, locale)}
                {request.hours != null && ` · ${request.hours}h`}
              </p>
            )}
            {request.total_days != null && (
              <p className="text-xs text-muted-foreground mt-0.5">
                {request.total_days} {t('days')}
              </p>
            )}
          </div>
          <Badge variant={STATUS_VARIANT[request.status] ?? 'secondary'}>
            {t(request.status as any)}
          </Badge>
        </div>

        {request.reason && (
          <p className="text-xs text-muted-foreground line-clamp-2">{request.reason}</p>
        )}
      </Link>

      {canCancel && (
        <Button
          variant="outline"
          size="sm"
          className="w-full text-destructive hover:text-destructive"
          onClick={handleCancel}
          disabled={cancel.isPending}
        >
          {t('cancelled')}
        </Button>
      )}
    </div>
  );
}

export function MyRequestsList() {
  const t = useTranslations('portalRequests');
  const tCommon = useTranslations('common');
  const [status, setStatus] = useState<StatusFilter>('all');

  const { data, isLoading } = usePortalMyRequests(
    status === 'all' ? { per_page: 20 } : { status, per_page: 20 },
  );
  const requests = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{t('title')}</h1>
        <Link href="/portal/requests/new" className={cn(buttonVariants({ size: 'sm' }))}>
          <Plus className="me-1.5 h-4 w-4" aria-hidden="true" />
          {t('newRequest')}
        </Link>
      </div>

      <Tabs value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
        <TabsList className="w-full">
          <TabsTrigger value="all" className="flex-1">{t('all')}</TabsTrigger>
          <TabsTrigger value="pending" className="flex-1">{t('pending')}</TabsTrigger>
          <TabsTrigger value="approved" className="flex-1">{t('approved')}</TabsTrigger>
          <TabsTrigger value="rejected" className="flex-1">{t('rejected')}</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <span role="status" aria-label={tCommon('loading')} className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <p className="text-sm text-muted-foreground">{t('noRequests')}</p>
          <Link href="/portal/requests/new" className={cn(buttonVariants({ size: 'sm' }), 'mt-4')}>
            {t('newRequest')}
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <RequestCard key={r.id} request={r} />
          ))}
        </div>
      )}
    </div>
  );
}
