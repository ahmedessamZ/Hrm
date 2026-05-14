'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AlertCircle, Clock, Loader2, QrCode } from 'lucide-react';
import { usePortalToday, usePortalCheckIn, usePortalCheckOut, usePortalDuration } from '@/lib/hooks/portal/usePortalAttendance';
import { formatTime } from '@/lib/date';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import dynamic from 'next/dynamic';

const QrScannerDialog = dynamic(
  () => import('./QrScannerDialog').then((m) => m.QrScannerDialog),
  { ssr: false },
);

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function parseCheckInSeconds(checkInTime: string | null): number {
  if (!checkInTime) return 0;
  const [h, m, s] = checkInTime.split(':').map(Number);
  const now = new Date();
  const checkIn = new Date();
  checkIn.setHours(h, m, s, 0);
  return Math.max(0, Math.floor((now.getTime() - checkIn.getTime()) / 1000));
}

export function CheckInOutCard() {
  const t = useTranslations('portalHome');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const pushToast = useUIStore((s) => s.pushToast);
  const { data, isLoading } = usePortalToday();
  const checkIn = usePortalCheckIn();
  const checkOut = usePortalCheckOut();
  const { data: durationData, pollingActive, lastSuccessAt, resumePolling } = usePortalDuration();
  const [qrOpen, setQrOpen] = useState(false);

  const today = data?.data;
  const isCheckedIn = today?.is_checked_in ?? false;
  const isCheckedOut = !!today?.check_out_time;

  // Running timer — seeded from server duration on each successful poll
  const [elapsed, setElapsed] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Sync timer from server whenever a fresh duration arrives
  useEffect(() => {
    const serverMinutes = durationData?.data?.duration_minutes;
    if (isCheckedIn && !isCheckedOut && serverMinutes != null) {
      setElapsed(serverMinutes * 60);
    }
  }, [durationData?.data?.duration_minutes, isCheckedIn, isCheckedOut]);

  useEffect(() => {
    if (isCheckedIn && !isCheckedOut && today?.check_in_time) {
      setElapsed(parseCheckInSeconds(today.check_in_time));
      timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setElapsed(0);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isCheckedIn, isCheckedOut, today?.check_in_time]);

  async function handleCheckIn() {
    try {
      await checkIn.mutateAsync();
      pushToast({ variant: 'success', title: t('checkedIn') });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t('checkInError');
      pushToast({ variant: 'error', title: msg });
    }
  }

  async function handleCheckOut() {
    try {
      await checkOut.mutateAsync();
      pushToast({ variant: 'success', title: t('checkOut') });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t('checkOutError');
      pushToast({ variant: 'error', title: msg });
    }
  }

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 flex items-center justify-center min-h-[160px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" role="status" aria-label={tCommon('loading')} />
      </div>
    );
  }

  return (
    <>
      <div
        className="rounded-xl border border-border bg-card p-6 space-y-4 cursor-default"
        onClick={!pollingActive ? resumePolling : undefined}
        role={!pollingActive ? 'button' : undefined}
        aria-label={!pollingActive ? t('durationTimer.resumeLabel') : undefined}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <span className="text-sm font-medium text-muted-foreground">{t('duration')}</span>
          </div>
          <Badge
            variant={isCheckedIn && !isCheckedOut ? 'default' : 'secondary'}
            className={cn(isCheckedIn && !isCheckedOut && 'bg-green-500 text-white hover:bg-green-500/90')}
          >
            {isCheckedIn && !isCheckedOut ? t('checkedIn') : t('notCheckedIn')}
          </Badge>
        </div>

        {isCheckedIn && !isCheckedOut && (
          <div className="text-center space-y-1">
            <p className="text-4xl font-mono font-semibold tabular-nums" aria-live="polite">
              {formatDuration(elapsed)}
            </p>
            {!pollingActive && lastSuccessAt && (
              <p className="flex items-center justify-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                <AlertCircle className="h-3 w-3" aria-hidden="true" />
                {t('durationTimer.staleLabel', { time: formatTime(lastSuccessAt.toISOString(), locale) })}
              </p>
            )}
          </div>
        )}

        <div className="flex gap-2">
          {!isCheckedIn && !isCheckedOut && (
            <Button
              className="flex-1"
              onClick={handleCheckIn}
              disabled={checkIn.isPending}
            >
              {checkIn.isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {checkIn.isPending ? t('checkingIn') : t('checkIn')}
            </Button>
          )}

          {isCheckedIn && !isCheckedOut && (
            <Button
              variant="outline"
              className="flex-1"
              onClick={handleCheckOut}
              disabled={checkOut.isPending}
            >
              {checkOut.isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {checkOut.isPending ? t('checkingOut') : t('checkOut')}
            </Button>
          )}

          {!isCheckedIn && !isCheckedOut && (
            <Button
              variant="outline"
              size="icon"
              aria-label={t('scanQr')}
              onClick={() => setQrOpen(true)}
            >
              <QrCode className="h-5 w-5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      <QrScannerDialog open={qrOpen} onClose={() => setQrOpen(false)} />
    </>
  );
}
