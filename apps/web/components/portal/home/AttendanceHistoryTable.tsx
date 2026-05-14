'use client';

import { useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { usePortalAttendanceList } from '@/lib/hooks/portal/usePortalAttendance';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { formatDate, toYmd } from '@/lib/date';
import { cn } from '@/lib/utils';
import type { AttendanceResource } from '@hrm/types';

const DOW_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
type DowKey = (typeof DOW_KEYS)[number];

function todayYmd(): string {
  return toYmd(new Date());
}

function weekStart(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const mon = new Date(d);
  mon.setDate(d.getDate() + diff);
  return toYmd(mon);
}

function monthStart(): string {
  const d = new Date();
  return toYmd(new Date(d.getFullYear(), d.getMonth(), 1));
}

type TabKey = 'today' | 'week' | 'month' | 'late';

interface AttendanceRowProps {
  record: AttendanceResource;
  locale: string;
}

function AttendanceRow({ record, locale }: AttendanceRowProps) {
  const t = useTranslations('portalHome');
  const dowKey = DOW_KEYS[new Date(record.date).getDay()] as DowKey;

  return (
    <tr className="border-b border-border last:border-0">
      <td className="py-2 ps-4 pe-4 text-sm">
        <div>{formatDate(record.date, locale)}</div>
        <div className="text-xs text-muted-foreground">
          {t(`historyTabs.dayOfWeek.${dowKey}`)}
        </div>
      </td>
      <td className="py-2 pe-4 text-sm tabular-nums">
        {record.check_in_time ? record.check_in_time.slice(0, 5) : '—'}
      </td>
      <td className="py-2 pe-4 text-sm tabular-nums">
        {record.check_out_time ? record.check_out_time.slice(0, 5) : '—'}
      </td>
      <td className="py-2 pe-4 text-sm tabular-nums">
        {record.working_hours != null ? `${record.working_hours.toFixed(1)}h` : '—'}
      </td>
      <td className="py-2 pe-4 text-sm">
        <Badge
          variant={record.is_late ? 'destructive' : 'default'}
          className={cn(!record.is_late && 'bg-green-500 text-white hover:bg-green-500/90')}
        >
          {record.is_late ? t('lateStatus') : t('present')}
        </Badge>
      </td>
    </tr>
  );
}

export function AttendanceHistoryTable() {
  const t = useTranslations('portalHome');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const [tab, setTab] = useState<TabKey>('today');
  const [missingHoursOnly, setMissingHoursOnly] = useState(false);

  const today = todayYmd();

  const queryParams = {
    today: { date_from: today, date_to: today, per_page: 5 },
    week:  { date_from: weekStart(), date_to: today, per_page: 7 },
    month: { date_from: monthStart(), date_to: today, per_page: 31 },
    late:  { date_from: monthStart(), date_to: today, is_late: true as const, per_page: 31 },
  }[tab];

  const { data, isLoading } = usePortalAttendanceList(queryParams);

  const records = (data?.data ?? []).filter((r) => {
    if (tab === 'late' && missingHoursOnly) return (r.missing_hours ?? 0) > 0;
    return true;
  });

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <Tabs value={tab} onValueChange={(v) => { setTab(v as TabKey); setMissingHoursOnly(false); }}>
        <div className="border-b border-border px-4 pt-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">{t('attendanceHistory')}</h2>
            {tab === 'late' && (
              <button
                onClick={() => setMissingHoursOnly((v) => !v)}
                className={cn(
                  'text-xs px-2 py-1 rounded-full border transition-colors min-h-[44px] flex items-center',
                  missingHoursOnly
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-muted-foreground hover:border-primary hover:text-foreground',
                )}
                aria-pressed={missingHoursOnly}
              >
                {t('historyTabs.missingHoursOnly')}
              </button>
            )}
          </div>
          <TabsList className="w-full">
            <TabsTrigger value="today" className="flex-1 min-h-[44px]">{t('today')}</TabsTrigger>
            <TabsTrigger value="week" className="flex-1 min-h-[44px]">{t('thisWeek')}</TabsTrigger>
            <TabsTrigger value="month" className="flex-1 min-h-[44px]">{t('thisMonth')}</TabsTrigger>
            <TabsTrigger value="late" className="flex-1 min-h-[44px]">{t('late')}</TabsTrigger>
          </TabsList>
        </div>

        {(['today', 'week', 'month', 'late'] as TabKey[]).map((key) => (
          <TabsContent key={key} value={key} className="m-0">
            {isLoading ? (
              <div className="p-6 text-center">
                <span role="status" aria-label={tCommon('loading')} className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              </div>
            ) : records.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                {t('noAttendanceToday')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="text-start py-2 ps-4 pe-4 font-normal">{t('date')}</th>
                      <th className="text-start py-2 pe-4 font-normal">{t('checkInTime')}</th>
                      <th className="text-start py-2 pe-4 font-normal">{t('checkOutTime')}</th>
                      <th className="text-start py-2 pe-4 font-normal">{t('hoursWorked')}</th>
                      <th className="text-start py-2 pe-4 font-normal">{t('status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((r) => (
                      <AttendanceRow key={r.id} record={r} locale={locale} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
