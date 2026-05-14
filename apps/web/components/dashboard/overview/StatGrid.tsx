import { getTranslations } from 'next-intl/server';
import { TrendingUp, UserMinus, Clock, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AdminOverviewData } from '@hrm/types';

interface StatTileProps {
  label: string;
  sublabel: string;
  value: string | number;
  icon: React.ReactNode;
  progress?: number;
  variant?: 'default' | 'warning' | 'success' | 'info';
}

function StatTile({ label, sublabel, value, icon, progress, variant = 'default' }: StatTileProps) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card px-5 py-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="mt-0.5 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
        </div>
        <div
          className={cn(
            'flex h-9 w-9 items-center justify-center rounded-lg',
            variant === 'success' && 'bg-status-success text-status-success-fg',
            variant === 'warning' && 'bg-status-warning text-status-warning-fg',
            variant === 'info'    && 'bg-status-info text-status-info-fg',
            variant === 'default' && 'bg-primary/10 text-primary',
          )}
        >
          {icon}
        </div>
      </div>

      {progress !== undefined && (
        <div className="space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
            <div
              className={cn(
                'h-full rounded-full transition-all',
                variant === 'success' && 'bg-status-success-fg',
                variant === 'warning' && 'bg-status-warning-fg',
                variant === 'info'    && 'bg-status-info-fg',
                variant === 'default' && 'bg-primary',
              )}
              style={{ width: `${Math.min(progress, 100)}%` }}
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            />
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground">{sublabel}</p>
    </div>
  );
}

interface StatGridProps {
  overview: AdminOverviewData | null;
}

export async function StatGrid({ overview }: StatGridProps) {
  const t = await getTranslations('dashboard');

  const attendancePct = overview?.attendance_rate_this_month ?? 0;
  const absentCount   = overview?.absent_today ?? 0;
  const activeCount   = overview?.active_today ?? 0;
  const pendingCount  = overview?.pending_requests ?? 0;
  const headcount     = overview?.headcount ?? 0;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        label={t('attendance_rate')}
        sublabel={t('this_month')}
        value={`${attendancePct}%`}
        icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
        progress={attendancePct}
        variant="success"
      />
      <StatTile
        label={t('absent_today')}
        sublabel={headcount ? t('of_headcount', { count: headcount }) : '—'}
        value={absentCount}
        icon={<UserMinus className="h-4 w-4" aria-hidden="true" />}
        variant="warning"
      />
      <StatTile
        label={t('active_today')}
        sublabel={headcount ? t('of_headcount', { count: headcount }) : '—'}
        value={activeCount}
        icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
        progress={headcount ? Math.round((activeCount / headcount) * 100) : 0}
        variant="info"
      />
      <StatTile
        label={t('pending_requests')}
        sublabel={t('awaiting_approval')}
        value={pendingCount}
        icon={<Clock className="h-4 w-4" aria-hidden="true" />}
        variant="default"
      />
    </div>
  );
}
