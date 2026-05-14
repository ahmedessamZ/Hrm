'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Users, CheckCircle2, Clock, MinusCircle, Wallet } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useMedicalRecordStats } from '@/lib/hooks/dashboard/useMedicalRecords';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * 5-tile V2 stat summary row. Reads aggregates from `useMedicalRecordStats`
 * (which queries the unbounded `?limit=100` cache and runs
 * `computeMedicalRecordStats`). All currency formatting falls back to `'EGP'`
 * until M14 exposes a settings-side currency code.
 */
export function MedicalRecordStats() {
  const t = useTranslations('medicalInsurance.stats');
  const locale = useLocale();
  const { data, isLoading } = useMedicalRecordStats();

  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-[88px] w-full rounded-lg" />
        ))}
      </div>
    );
  }

  const donePercent =
    data.total > 0 ? Math.round((data.done / data.total) * 100) : 0;
  const monthlyEquivalent =
    Math.round((data.totalAnnualCost / 12) * 100) / 100;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <StatTile
        icon={Users}
        iconClass="bg-primary/10 text-primary"
        label={t('total')}
        value={String(data.total)}
      />
      <StatTile
        icon={CheckCircle2}
        iconClass="bg-status-success/15 text-status-success"
        label={t('done')}
        value={String(data.done)}
        sub={t('donePercent', { percent: donePercent })}
      />
      <StatTile
        icon={Clock}
        iconClass="bg-status-warning/15 text-status-warning"
        label={t('pending')}
        value={String(data.pending)}
      />
      <StatTile
        icon={MinusCircle}
        iconClass="bg-muted text-muted-foreground"
        label={t('notApplicable')}
        value={String(data.notApplicable)}
      />
      <StatTile
        icon={Wallet}
        iconClass="bg-status-info/15 text-status-info"
        label={t('totalAnnualCost')}
        value={formatCurrency(data.totalAnnualCost, locale, 'EGP')}
        sub={t('monthlyEquivalent', {
          amount: formatCurrency(monthlyEquivalent, locale, 'EGP'),
        })}
      />
    </div>
  );
}

interface StatTileProps {
  icon: typeof Users;
  iconClass: string;
  label: string;
  value: string;
  sub?: string;
}

function StatTile({ icon: Icon, iconClass, label, value, sub }: StatTileProps) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 p-4">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-md', iconClass)}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
            {label}
          </div>
          <div className="truncate text-2xl font-semibold tracking-tight">
            {value}
          </div>
          {sub && (
            <div className="text-muted-foreground mt-0.5 truncate text-xs">
              {sub}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
