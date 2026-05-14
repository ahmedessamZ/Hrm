'use client';

import { useTranslations } from 'next-intl';
import { usePortalStats } from '@/lib/hooks/portal/usePortalAttendance';

interface AttendanceStatsProps {
  month: string; // 'YYYY-MM'
}

export function AttendanceStats({ month }: AttendanceStatsProps){
  const t = useTranslations('portalAttendance');
  const { data, isLoading } = usePortalStats(month);

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="grid grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="animate-pulse bg-muted rounded h-16" />
          ))}
        </div>
      </div>
    );
  }

  const stats = data?.data;

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="grid grid-cols-4 gap-3">
        <div className="flex flex-col items-center text-center gap-1">
          <span className="text-2xl font-semibold tabular-nums">
            {stats != null ? `${stats.total_working_hours.toFixed(1)}h` : '—'}
          </span>
          <span className="text-xs text-muted-foreground">{t('stats.totalHours')}</span>
        </div>

        <div className="flex flex-col items-center text-center gap-1">
          <span className="text-2xl font-semibold tabular-nums">
            {stats != null ? stats.late_days_count : '—'}
          </span>
          <span className="text-xs text-muted-foreground">{t('stats.lateCount')}</span>
        </div>

        <div className="flex flex-col items-center text-center gap-1">
          <span className="text-2xl font-semibold tabular-nums">
            {stats != null ? stats.present_days_count : '—'}
          </span>
          <span className="text-xs text-muted-foreground">{t('stats.presentDays')}</span>
        </div>

        <div className="flex flex-col items-center text-center gap-1">
          <span className="text-2xl font-semibold tabular-nums">
            {stats != null ? stats.absent_days_count : '—'}
          </span>
          <span className="text-xs text-muted-foreground">{t('stats.absentDays')}</span>
        </div>
      </div>
    </div>
  );
}
