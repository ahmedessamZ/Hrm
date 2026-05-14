'use client';

import { useTranslations } from 'next-intl';
import { usePortalToday } from '@/lib/hooks/portal/usePortalAttendance';

function StatItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-semibold tabular-nums">{value}</span>
    </div>
  );
}

export function TodayStatsBand() {
  const t = useTranslations('portalHome');
  const { data } = usePortalToday();
  const today = data?.data;

  if (!today) return null;

  const hours = today.working_hours != null
    ? `${today.working_hours.toFixed(1)}h`
    : '—';
  const late = today.late_minutes > 0 ? `${today.late_minutes}m` : '—';
  const checkIn = today.check_in_time ? today.check_in_time.slice(0, 5) : '—';
  const checkOut = today.check_out_time ? today.check_out_time.slice(0, 5) : '—';

  return (
    <div className="rounded-xl border border-border bg-card px-6 py-4 grid grid-cols-4 divide-x divide-border">
      <StatItem label={t('checkInTime')} value={checkIn} />
      <StatItem label={t('checkOutTime')} value={checkOut} />
      <StatItem label={t('hoursWorked')} value={hours} />
      <StatItem label={t('lateMinutes')} value={late} />
    </div>
  );
}
