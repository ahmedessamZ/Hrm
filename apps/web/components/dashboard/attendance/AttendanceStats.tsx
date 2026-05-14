'use client';

import { Clock, Timer, UserCheck, Users, UserX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAttendanceStats } from '@/lib/hooks/dashboard/useAttendance';
import { M21_PERMISSIONS, usePermission } from '@/lib/hooks/usePermission';
import type { AdminAttendanceStatsResponse } from '@hrm/types';

interface Props {
  /** Optional server-side initial data; client falls back to live fetch. */
  initial?: AdminAttendanceStatsResponse;
}

/**
 * 5-card today-only stats bar (M06 ships exactly these fields).
 * Wrapper renders nothing if the user lacks `attendance.view-reports`.
 */
export function AttendanceStats({ initial }: Props) {
  const { can } = usePermission();
  const t = useTranslations('attendance.stats');

  // Hooks must run unconditionally.
  const query = useAttendanceStats();
  const stats = query.data ?? initial;
  const isLoading = !stats && query.isLoading;

  if (!can(M21_PERMISSIONS.ATTENDANCE_VIEW_REPORTS)) {
    return null;
  }

  const cards: ReadonlyArray<{
    key: string;
    label: string;
    value: string;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    accent: string;
  }> = [
    {
      key: 'total_active',
      label: t('total_active'),
      value: stats ? String(stats.total_active_employees) : '–',
      icon: Users,
      accent: 'text-foreground',
    },
    {
      key: 'checked_in_today',
      label: t('checked_in_today'),
      value: stats ? String(stats.checked_in_today) : '–',
      icon: UserCheck,
      accent: 'text-status-success-fg',
    },
    {
      key: 'absent_today',
      label: t('absent_today'),
      value: stats ? String(stats.absent_today) : '–',
      icon: UserX,
      accent: 'text-status-error-fg',
    },
    {
      key: 'late_today',
      label: t('late_today'),
      value: stats ? String(stats.late_today) : '–',
      icon: Clock,
      accent: 'text-status-warning-fg',
    },
    {
      key: 'avg_hours_today',
      label: t('avg_hours_today'),
      value: stats
        ? `${Number(stats.average_hours_today).toFixed(1)} ${t('hours_suffix')}`
        : '–',
      icon: Timer,
      accent: 'text-primary',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
      {cards.map((c) => (
        <Card key={c.key}>
          <CardContent className="flex items-center gap-3 p-4">
            <div className={cn('rounded-md bg-muted p-2', c.accent)}>
              <c.icon className="h-4 w-4" aria-hidden={true} />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-muted-foreground truncate text-xs font-medium uppercase tracking-wide">
                {c.label}
              </span>
              {isLoading ? (
                <Skeleton className="mt-1 h-6 w-16" />
              ) : (
                <span className={cn('text-2xl font-semibold tabular-nums', c.accent)}>
                  {c.value}
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
