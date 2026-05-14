'use client';

import { useTranslations } from 'next-intl';
import { usePortalMyBalance, usePortalAttendanceTypes } from '@/lib/hooks/portal/usePortalLeaves';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

function ProgressBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
      <div
        className={cn('h-full rounded-full transition-all', pct >= 90 ? 'bg-destructive' : pct >= 70 ? 'bg-amber-500' : 'bg-primary')}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function BalanceTile({ label, total, used, pending, available, unlocked }: {
  label: string;
  total: number;
  used: number;
  pending: number;
  available: number;
  unlocked: boolean;
}) {
  const t = useTranslations('portalBalance');
  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="font-medium text-sm">{label}</p>
        <Badge variant={unlocked ? 'default' : 'secondary'}>
          {unlocked ? t('unlocked') : t('locked')}
        </Badge>
      </div>
      <ProgressBar value={used + pending} max={total} />
      <div className="grid grid-cols-4 text-center text-xs gap-1">
        <div>
          <p className="text-muted-foreground">{t('total')}</p>
          <p className="font-semibold">{total}</p>
        </div>
        <div>
          <p className="text-muted-foreground">{t('used')}</p>
          <p className="font-semibold">{used}</p>
        </div>
        <div>
          <p className="text-muted-foreground">{t('pending')}</p>
          <p className="font-semibold">{pending}</p>
        </div>
        <div>
          <p className="text-muted-foreground">{t('available')}</p>
          <p className="font-semibold text-primary">{available}</p>
        </div>
      </div>
    </div>
  );
}

export function BalancePage() {
  const t = useTranslations('portalBalance');
  const tCommon = useTranslations('common');
  const { data: balData, isLoading: balLoading } = usePortalMyBalance();
  const { data: attData, isLoading: attLoading } = usePortalAttendanceTypes();

  const balances = balData?.data ?? [];
  const attTypes = attData?.data ?? [];

  const isLoading = balLoading || attLoading;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span role="status" aria-label={tCommon('loading')} className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <h1 className="text-xl font-semibold">{t('title')}</h1>

      {balances.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
            {t('vacationBalance')}
          </h2>
          <div className="space-y-3">
            {balances.map((b) => (
              <BalanceTile
                key={b.vacation_type_id}
                label={b.vacation_type_name}
                total={b.total}
                used={b.used}
                pending={b.pending}
                available={b.available}
                unlocked={b.unlocked}
              />
            ))}
          </div>
        </div>
      )}

      {attTypes.some((at) => at.has_limit) && (
        <div className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
            {t('attendanceUsage')}
          </h2>
          <div className="space-y-3">
            {attTypes.filter((at) => at.has_limit).map((at) => (
              <div key={at.id} className="rounded-xl border border-border bg-card p-4 space-y-2">
                <p className="font-medium text-sm">{at.name}</p>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {at.max_requests_per_month != null && (
                    <div>
                      <p className="text-muted-foreground">{t('monthlyRequests')}</p>
                      <p className="font-semibold">
                        {at.monthly_requests_used} / {at.max_requests_per_month}
                      </p>
                      <ProgressBar value={at.monthly_requests_used} max={at.max_requests_per_month} />
                    </div>
                  )}
                  {at.max_hours_per_month != null && (
                    <div>
                      <p className="text-muted-foreground">{t('monthlyHours')}</p>
                      <p className="font-semibold">
                        {at.monthly_hours_used.toFixed(1)} / {at.max_hours_per_month}h
                      </p>
                      <ProgressBar value={at.monthly_hours_used} max={at.max_hours_per_month} />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
