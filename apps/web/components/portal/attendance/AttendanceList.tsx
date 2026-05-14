'use client';

import { useTranslations, useLocale } from 'next-intl';
import { AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatDate, formatTime } from '@/lib/date';
import type { AttendanceResource } from '@hrm/types';

const DOW_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
type DowKey = (typeof DOW_KEYS)[number];

interface AttendanceListProps {
  records: AttendanceResource[];
  isLoading?: boolean;
  selectedDate?: string;
}

export function AttendanceList({ records, isLoading, selectedDate }: AttendanceListProps){
  const t = useTranslations();
  const locale = useLocale();

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <TableHead />
          </thead>
          <tbody>
            {[0, 1, 2].map((i) => (
              <tr key={i} className="border-b border-border last:border-0">
                {[0, 1, 2, 3, 4, 5].map((j) => (
                  <td key={j} className={cn('py-3', j === 0 ? 'ps-4 pe-2' : 'pe-3')}>
                    <div className="animate-pulse bg-muted rounded h-4 w-full" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <TableHead />
          </thead>
        </table>
        <div className="py-10 text-center text-sm text-muted-foreground">
          {t('portalAttendance.list.noRecords')}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <TableHead />
        </thead>
        <tbody>
          {records.map((record) => {
            const dowKey = DOW_KEYS[new Date(record.date).getDay()] as DowKey;
            const isSelected = selectedDate === record.date;
            const hasMissingCheckOut = record.check_in_time !== null && record.check_out_time === null;

            return (
              <tr
                key={record.id}
                className={cn(
                  'border-b border-border last:border-0 transition-colors',
                  record.is_late && 'bg-yellow-50 dark:bg-yellow-900/10',
                  isSelected && !record.is_late && 'bg-primary/5',
                  isSelected && 'ring-2 ring-primary ring-inset',
                )}
              >
                {/* Date + Day-of-week */}
                <td className="py-3 ps-4 pe-2">
                  <div className="tabular-nums">{formatDate(record.date, locale)}</div>
                  <div className="text-xs text-muted-foreground">
                    {t(`portalHome.historyTabs.dayOfWeek.${dowKey}`)}
                  </div>
                </td>

                {/* Check-in */}
                <td className="py-3 pe-3 tabular-nums">
                  {record.check_in_time ? formatTime(record.check_in_time, locale) : '—'}
                </td>

                {/* Check-out */}
                <td className="py-3 pe-3 tabular-nums">
                  {hasMissingCheckOut ? (
                    <span className="inline-flex items-center gap-1 text-amber-500">
                      <span>—</span>
                      <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    </span>
                  ) : record.check_out_time ? (
                    formatTime(record.check_out_time, locale)
                  ) : (
                    '—'
                  )}
                </td>

                {/* Working hours */}
                <td className="py-3 pe-3 tabular-nums">
                  {record.working_hours != null ? `${record.working_hours.toFixed(1)}h` : '—'}
                </td>

                {/* Late minutes */}
                <td className="py-3 pe-3 tabular-nums">
                  {record.is_late && record.late_minutes > 0 ? (
                    <Badge variant="destructive" className="tabular-nums">
                      {record.late_minutes}m
                    </Badge>
                  ) : (
                    '—'
                  )}
                </td>

                {/* Status + Manual badge */}
                <td className="py-3 pe-3">
                  <div className="flex flex-wrap items-center gap-1">
                    <Badge
                      variant={record.is_late ? 'destructive' : 'default'}
                      className={cn(!record.is_late && 'bg-green-500 text-white hover:bg-green-500/90')}
                    >
                      {record.is_late
                        ? t('portalHome.lateStatus')
                        : t('portalHome.present')}
                    </Badge>
                    {record.is_manual && (
                      <Badge variant="secondary">
                        {t('portalAttendance.list.manual')}
                      </Badge>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TableHead(){
  const t = useTranslations();
  return (
    <tr className="border-b border-border text-xs text-muted-foreground">
      <th className="text-start font-normal py-3 ps-4 pe-2">
        {t('portalAttendance.list.date')}
      </th>
      <th className="text-start font-normal py-3 pe-3">
        {t('portalAttendance.list.checkIn')}
      </th>
      <th className="text-start font-normal py-3 pe-3">
        {t('portalAttendance.list.checkOut')}
      </th>
      <th className="text-start font-normal py-3 pe-3">
        {t('portalAttendance.list.workingHours')}
      </th>
      <th className="text-start font-normal py-3 pe-3">
        {t('portalAttendance.list.lateMinutes')}
      </th>
      <th className="text-start font-normal py-3 pe-3">
        {t('portalHome.status')}
      </th>
    </tr>
  );
}
