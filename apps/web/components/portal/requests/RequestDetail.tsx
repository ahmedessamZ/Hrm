'use client';

import { useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { ArrowLeft, Download, Loader2 } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { usePortalMyRequest, usePortalCancelRequest } from '@/lib/hooks/portal/usePortalLeaves';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import { Button, buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatDate, formatDateTime, formatTime } from '@/lib/date';
import { cn } from '@/lib/utils';
import { STATUS_VARIANT } from './statusVariant';

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-2 py-2 border-b border-border last:border-0 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

export function RequestDetail({ id }: { id: string }) {
  const t = useTranslations('portalRequests');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const pushToast = useUIStore((s) => s.pushToast);
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data, isLoading } = usePortalMyRequest(id);
  const cancel = usePortalCancelRequest();

  const request = data?.data;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span
          role="status"
          aria-label={tCommon('loading')}
          className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      </div>
    );
  }

  if (!request) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        {tCommon('no_results')}
      </div>
    );
  }

  const typeName =
    request.type === 'vacation'
      ? (request.vacation_type_name ?? t('vacation'))
      : (request.attendance_type_name ?? t('attendance'));

  const canCancel = request.status === 'pending' || request.status === 'escalated';

  async function handleCancel() {
    try {
      await cancel.mutateAsync(id);
      pushToast({ variant: 'success', title: t('cancelSuccess') });
      setDialogOpen(false);
      router.push('/portal/requests');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t('cancelError');
      pushToast({ variant: 'error', title: msg });
      setDialogOpen(false);
    }
  }

  return (
    <div className="space-y-4 max-w-lg mx-auto">
      <div className="flex items-center gap-3">
        <Link
          href="/portal/requests"
          className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'shrink-0')}
          aria-label={tCommon('previous')}
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        </Link>
        <h1 className="text-xl font-semibold">{t('detail.title')}</h1>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 space-y-1">
        <div className="flex items-center justify-between gap-2 mb-3">
          <p className="font-semibold text-base">{typeName}</p>
          <Badge variant={STATUS_VARIANT[request.status] ?? 'secondary'}>
            {t(request.status as any)}
          </Badge>
        </div>

        {request.start_date && request.end_date && (
          <DetailRow
            label={t('from')}
            value={`${formatDate(request.start_date, locale)} — ${formatDate(request.end_date, locale)}`}
          />
        )}

        {request.request_date && (
          <DetailRow
            label={t('on')}
            value={formatDate(request.request_date, locale)}
          />
        )}

        {request.start_time && (
          <DetailRow
            label={t('detail.startTime')}
            value={formatTime(request.start_time, locale)}
          />
        )}

        {request.end_time && (
          <DetailRow
            label={t('detail.endTime')}
            value={formatTime(request.end_time, locale)}
          />
        )}

        {request.total_days != null && (
          <DetailRow
            label={t('detail.totalDays')}
            value={`${request.total_days} ${t('days')}`}
          />
        )}

        {request.hours != null && (
          <DetailRow
            label={t('detail.totalHours')}
            value={`${request.hours} ${t('hours')}`}
          />
        )}

        <DetailRow label={t('reason')} value={request.reason} />
      </div>

      {(request.reviewed_by || request.reviewed_at || request.rejection_reason) && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-1 text-sm">
          {request.reviewed_by && (
            <p className="text-muted-foreground">
              {t('detail.reviewedBy', { name: request.reviewed_by })}
            </p>
          )}
          {request.reviewed_at && (
            <p className="text-muted-foreground">
              {t('detail.reviewedAt', { date: formatDateTime(request.reviewed_at, locale) })}
            </p>
          )}
          {request.rejection_reason && (
            <DetailRow
              label={t('detail.rejectionReason')}
              value={request.rejection_reason}
            />
          )}
        </div>
      )}

      {request.attachment_url && (
        <a
          href={request.attachment_url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-full')}
        >
          <Download className="me-2 h-4 w-4" aria-hidden="true" />
          {t('detail.downloadAttachment')}
        </a>
      )}

      {canCancel && (
        <>
          <Button
            variant="outline"
            className="w-full text-destructive hover:text-destructive"
            onClick={() => setDialogOpen(true)}
          >
            {t('detail.cancelRequest')}
          </Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('detail.cancelRequest')}</DialogTitle>
              <DialogDescription>{t('detail.cancelConfirm')}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                {tCommon('cancel')}
              </Button>
              <Button
                variant="destructive"
                onClick={handleCancel}
                disabled={cancel.isPending}
              >
                {cancel.isPending && (
                  <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {t('detail.cancelButton')}
              </Button>
            </DialogFooter>
          </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
