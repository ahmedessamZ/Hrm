'use client';

import { useTranslations } from 'next-intl';
import { AlertCircle, CheckCircle, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { VacationTypeResource, AttendanceTypeUsageResource } from '@hrm/types';
import type { BalanceResource } from '@/lib/api/portal/leaves';

type Indicator = 'ok' | 'warn' | 'error';

function indicatorColor(status: Indicator) {
  return {
    ok: 'text-green-600',
    warn: 'text-amber-500',
    error: 'text-destructive',
  }[status];
}

function IndicatorIcon({ status }: { status: Indicator }) {
  if (status === 'error') return <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (status === 'warn') return <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />;
  return <CheckCircle className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

function RegRow({ label, value, status }: { label: string; value: string; status: Indicator }) {
  return (
    <div className={cn('flex items-center justify-between gap-2 text-sm', indicatorColor(status))}>
      <div className="flex items-center gap-1.5">
        <IndicatorIcon status={status} />
        <span>{label}</span>
      </div>
      <span className="font-medium">{value}</span>
    </div>
  );
}

interface VacationRegulationCardProps {
  type: VacationTypeResource;
  balance: BalanceResource | undefined;
  startDate?: string;
  endDate?: string;
}

export function VacationRegulationCard({ type, balance }: VacationRegulationCardProps) {
  const t = useTranslations('portalWizard');

  const available = balance?.available ?? 0;
  const used = balance?.used ?? 0;
  const pending = balance?.pending ?? 0;
  const total = balance?.total ?? type.balance;
  const unlocked = balance?.unlocked ?? true;

  const rows: { label: string; value: string; status: Indicator }[] = [];

  if (!unlocked) {
    rows.push({ label: t('locked'), value: '', status: 'error' });
  }

  if (type.notice_days > 0) {
    rows.push({
      label: t('noticeDays', { days: type.notice_days }),
      value: '',
      status: 'warn',
    });
  }

  if (type.max_days_per_month != null) {
    const monthStatus: Indicator = used >= type.max_days_per_month ? 'error' : used >= type.max_days_per_month * 0.7 ? 'warn' : 'ok';
    rows.push({
      label: t('monthlyDaysUsed', { used, max: type.max_days_per_month }),
      value: '',
      status: monthStatus,
    });
  }

  rows.push({
    label: t('balanceSummary'),
    value: `${available} / ${total}`,
    status: available <= 0 ? 'error' : available <= 2 ? 'warn' : 'ok',
  });

  if (pending > 0) {
    rows.push({
      label: t('pending'),
      value: `${pending} ${t('daysUnit')}`,
      status: 'warn',
    });
  }

  return (
    <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
      {unlocked ? null : (
        <div className="flex items-center gap-1.5 text-sm text-destructive font-medium">
          <Lock className="h-4 w-4" aria-hidden="true" />
          {t('locked')}
        </div>
      )}
      {rows.filter((r) => r.label !== t('locked')).map((r, i) => (
        <RegRow key={i} label={r.label} value={r.value} status={r.status} />
      ))}
    </div>
  );
}

interface AttendanceRegulationCardProps {
  type: AttendanceTypeUsageResource;
  requestedHours?: number;
}

export function AttendanceRegulationCard({ type, requestedHours }: AttendanceRegulationCardProps) {
  const t = useTranslations('portalWizard');

  if (!type.has_limit) {
    return (
      <div className="rounded-lg border border-border bg-muted/40 p-3">
        <p className="text-sm text-muted-foreground">{t('noLimit')}</p>
      </div>
    );
  }

  const rows: { label: string; value: string; status: Indicator }[] = [];

  if (type.max_hours_per_request != null) {
    const hrStatus: Indicator = requestedHours != null && requestedHours > type.max_hours_per_request ? 'error' : 'ok';
    rows.push({
      label: t('maxHoursPerRequest', { hours: type.max_hours_per_request }),
      value: '',
      status: hrStatus,
    });
  }

  if (type.max_requests_per_month != null) {
    const reqStatus: Indicator =
      type.monthly_requests_used >= type.max_requests_per_month ? 'error' :
      type.monthly_requests_used >= type.max_requests_per_month * 0.7 ? 'warn' : 'ok';
    rows.push({
      label: t('monthlyRequestsUsed', { used: type.monthly_requests_used, max: type.max_requests_per_month }),
      value: '',
      status: reqStatus,
    });
  }

  if (type.max_hours_per_month != null) {
    const hrMonthStatus: Indicator =
      type.monthly_hours_used >= type.max_hours_per_month ? 'error' :
      type.monthly_hours_used >= type.max_hours_per_month * 0.7 ? 'warn' : 'ok';
    rows.push({
      label: t('monthlyHoursUsed', { used: type.monthly_hours_used.toFixed(1), max: type.max_hours_per_month }),
      value: '',
      status: hrMonthStatus,
    });
  }

  return (
    <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
      {rows.map((r, i) => (
        <RegRow key={i} label={r.label} value={r.value} status={r.status} />
      ))}
    </div>
  );
}

export function isAttendanceLimitReached(type: AttendanceTypeUsageResource, requestedHours?: number): boolean {
  if (!type.has_limit) return false;
  if (type.max_requests_per_month != null && type.monthly_requests_used >= type.max_requests_per_month) return true;
  if (type.max_hours_per_month != null && type.monthly_hours_used >= type.max_hours_per_month) return true;
  if (type.max_hours_per_request != null && requestedHours != null && requestedHours > type.max_hours_per_request) return true;
  return false;
}
