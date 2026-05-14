'use client';

import { useState, useEffect } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { ComboboxField } from '@/components/shared/ComboboxField';
import { cn } from '@/lib/utils';
import { formatDate } from '@/lib/date';
import { useAdmins } from '@/lib/hooks/dashboard/useRequests';
import type { RequestListItem } from '@hrm/types';

export type DialogMode = 'approve' | 'reject' | 'escalate';

interface ApproveRejectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: DialogMode;
  request: RequestListItem | null;
  onConfirm: (data: { notes?: string; rejection_reason?: string; escalated_to?: string }) => void;
  isLoading?: boolean;
}

export function ApproveRejectDialog({
  open,
  onOpenChange,
  mode,
  request,
  onConfirm,
  isLoading = false,
}: ApproveRejectDialogProps) {
  const t = useTranslations('requests');
  const tc = useTranslations('common');
  const locale = useLocale();
  const [notes, setNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [escalatedTo, setEscalatedTo] = useState('');
  const [touched, setTouched] = useState(false);

  const { data: admins = [], isLoading: adminsLoading } = useAdmins();

  useEffect(() => {
    if (open) {
      setNotes('');
      setRejectionReason('');
      setEscalatedTo('');
      setTouched(false);
    }
  }, [open]);

  if (!request) return null;

  const rejectError = touched && rejectionReason.length > 0 && rejectionReason.length < 10
    ? t('reject.reason_min_error')
    : null;
  const isRejectInvalid = mode === 'reject' && rejectionReason.length < 10;
  const isEscalateInvalid = mode === 'escalate' && escalatedTo.trim().length === 0;

  function handleConfirm() {
    if (mode === 'reject' && isRejectInvalid) {
      setTouched(true);
      return;
    }
    if (mode === 'escalate' && isEscalateInvalid) return;

    onConfirm({
      notes: mode === 'approve' ? (notes || undefined) : undefined,
      rejection_reason: mode === 'reject' ? rejectionReason : undefined,
      escalated_to: mode === 'escalate' ? escalatedTo.trim() : undefined,
    });
  }

  const title =
    mode === 'approve' ? t('approve.title') :
    mode === 'reject' ? t('reject.title') :
    t('escalate.title');

  const description =
    mode === 'approve' ? t('approve.description') :
    mode === 'reject' ? t('reject.description') :
    t('escalate.description');

  const confirmLabel =
    mode === 'approve' ? t('approve.confirm') :
    mode === 'reject' ? t('reject.confirm') :
    t('escalate.confirm');

  const isDestructive = mode === 'reject';

  const dateDisplay = request.start_date
    ? request.end_date && request.end_date !== request.start_date
      ? `${formatDate(request.start_date, locale)} — ${formatDate(request.end_date, locale)}`
      : formatDate(request.start_date, locale)
    : request.request_date
    ? formatDate(request.request_date, locale)
    : '—';

  return (
    <AlertDialog open={open} onOpenChange={isLoading ? undefined : onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>

        <div className="rounded-md border border-border bg-muted/30 p-3 text-sm space-y-1.5">
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">{t('request_summary.employee_id')}</span>
            <span className="font-mono text-xs">{request.employee_id.slice(0, 8)}…</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">{t('request_summary.type')}</span>
            <span className="capitalize">{request.type}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">{t('request_summary.dates')}</span>
            <span>{dateDisplay}</span>
          </div>
          {request.total_days != null && (
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">{t('columns.days')}</span>
              <span>{request.total_days}</span>
            </div>
          )}
          {request.hours != null && (
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">{t('columns.hours')}</span>
              <span>{request.hours}h</span>
            </div>
          )}
        </div>

        {mode === 'approve' && (
          <div className="space-y-1.5">
            <Label htmlFor="approve-notes">{t('approve.notes_label')}</Label>
            <Textarea
              id="approve-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('approve.notes_placeholder')}
              rows={3}
            />
          </div>
        )}

        {mode === 'reject' && (
          <div className="space-y-1.5">
            <Label htmlFor="reject-reason">{t('reject.reason_label')}</Label>
            <Textarea
              id="reject-reason"
              value={rejectionReason}
              onChange={(e) => { setRejectionReason(e.target.value); setTouched(true); }}
              placeholder={t('reject.reason_placeholder')}
              rows={3}
              className={cn(rejectError && 'border-destructive focus-visible:ring-destructive')}
            />
            {rejectError && (
              <p className="text-xs text-destructive">{rejectError}</p>
            )}
          </div>
        )}

        {mode === 'escalate' && (
          <div className="space-y-1.5">
            <Label>{t('escalate.admin_label')}</Label>
            <ComboboxField
              value={escalatedTo}
              onChange={setEscalatedTo}
              items={admins.map((a) => ({ id: a.id, label: `${a.name} (${a.email})` }))}
              placeholder={t('escalate.admin_placeholder')}
              searchPlaceholder={tc('search')}
              noResultsText={adminsLoading ? tc('loading') : tc('no_results')}
            />
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLoading}>{tc('cancel')}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => { e.preventDefault(); handleConfirm(); }}
            disabled={isLoading || (mode === 'reject' && isRejectInvalid && touched) || (mode === 'escalate' && isEscalateInvalid)}
            className={cn(
              isDestructive && 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
            )}
          >
            {isLoading ? <LoadingSpinner size="sm" /> : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
