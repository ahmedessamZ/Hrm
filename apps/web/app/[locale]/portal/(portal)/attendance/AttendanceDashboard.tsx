'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { usePortalAttendanceList } from '@/lib/hooks/portal/usePortalAttendance';
import { usePortalHolidays } from '@/lib/hooks/portal/usePortalHolidays';
import { MonthSelector } from '@/components/portal/attendance/MonthSelector';
import { AttendanceStats } from '@/components/portal/attendance/AttendanceStats';
import { AttendanceCalendar } from '@/components/portal/attendance/AttendanceCalendar';
import { AttendanceList } from '@/components/portal/attendance/AttendanceList';
import { toYmd, currentMonth } from '@/lib/date';

function monthDateRange(yyyyMM: string): { date_from: string; date_to: string } {
  const [y, m] = yyyyMM.split('-').map(Number);
  const first = new Date(y!, (m ?? 1) - 1, 1);
  const last = new Date(y!, m ?? 1, 0);
  return { date_from: toYmd(first), date_to: toYmd(last) };
}

export function AttendanceDashboard() {
  const t = useTranslations('portalAttendance');
  const [month, setMonth] = useState<string>(currentMonth());
  const [selectedDate, setSelectedDate] = useState<string | undefined>(undefined);

  const { date_from, date_to } = monthDateRange(month);

  const { data: listData, isLoading } = usePortalAttendanceList({
    date_from,
    date_to,
    per_page: 31,
  });

  const { data: holidaysData } = usePortalHolidays({ per_page: 50 });

  const records = listData?.data ?? [];
  const allHolidays = holidaysData?.data ?? [];

  // Filter holidays to those falling in the displayed month
  const monthHolidays = allHolidays.filter((h) => h.date.startsWith(date_from.slice(0, 7)));

  function handleMonthChange(newMonth: string) {
    setMonth(newMonth);
    setSelectedDate(undefined);
  }

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">{t('title')}</h1>
      </div>

      <MonthSelector month={month} onChange={handleMonthChange} />

      <AttendanceStats month={month} />

      <AttendanceCalendar
        month={month}
        records={records}
        holidays={monthHolidays}
        selectedDate={selectedDate}
        onDaySelect={setSelectedDate}
      />

      <AttendanceList
        records={records}
        isLoading={isLoading}
        selectedDate={selectedDate}
      />
    </div>
  );
}
