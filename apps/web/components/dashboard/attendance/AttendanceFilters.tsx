'use client';

import { useEffect, useMemo } from 'react';
import { Calendar as CalendarIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button, buttonVariants } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDepartments } from '@/lib/hooks/dashboard/useEmployees';
import { useUIStore } from '@/stores/ui';
import {
  ATTENDANCE_MAX_RANGE_DAYS,
  diffDays,
  formatDate,
  fromYmd,
  startOfMonth,
  startOfWeekSunday,
  toYmd,
} from '@/lib/date';
import { cn } from '@/lib/utils';
import { EmployeeFilterCombobox } from './EmployeeFilterCombobox';

const SPECIAL_DEPT_ALL = '__all__';

interface Props {
  dateFrom: string; // YYYY-MM-DD
  dateTo: string;
  employeeId: string | null;
  departmentId: string | null;
  onChange: (next: {
    dateFrom: string;
    dateTo: string;
    employeeId: string | null;
    departmentId: string | null;
  }) => void;
}

export function AttendanceFilters({
  dateFrom,
  dateTo,
  employeeId,
  departmentId,
  onChange,
}: Props) {
  const t = useTranslations('attendance.filters');
  const locale = useLocale();
  const pushToast = useUIStore((s) => s.pushToast);
  const { data: departments } = useDepartments();

  const fromDate = useMemo(() => fromYmd(dateFrom), [dateFrom]);
  const toDate = useMemo(() => fromYmd(dateTo), [dateTo]);

  // Auto-clamp on mount / prop change if range exceeds the cap.
  useEffect(() => {
    if (diffDays(fromDate, toDate) > ATTENDANCE_MAX_RANGE_DAYS) {
      const clamped = new Date(fromDate);
      clamped.setDate(clamped.getDate() + ATTENDANCE_MAX_RANGE_DAYS);
      onChange({
        dateFrom,
        dateTo: toYmd(clamped),
        employeeId,
        departmentId,
      });
      pushToast({ variant: 'info', title: t('range_too_long') });
    }
    // Only on changes to the raw strings — avoid loop from onChange identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFrom, dateTo]);

  const setFrom = (next?: Date) => {
    if (!next) return;
    const newFrom = toYmd(next);
    let newTo = dateTo;
    if (diffDays(next, toDate) > ATTENDANCE_MAX_RANGE_DAYS) {
      const clamped = new Date(next);
      clamped.setDate(clamped.getDate() + ATTENDANCE_MAX_RANGE_DAYS);
      newTo = toYmd(clamped);
      pushToast({ variant: 'info', title: t('range_too_long') });
    }
    if (newTo < newFrom) newTo = newFrom;
    onChange({ dateFrom: newFrom, dateTo: newTo, employeeId, departmentId });
  };

  const setTo = (next?: Date) => {
    if (!next) return;
    const newTo = toYmd(next);
    if (newTo < dateFrom) {
      onChange({ dateFrom: newTo, dateTo, employeeId, departmentId });
      return;
    }
    if (diffDays(fromDate, next) > ATTENDANCE_MAX_RANGE_DAYS) {
      pushToast({ variant: 'info', title: t('range_too_long') });
      return;
    }
    onChange({ dateFrom, dateTo: newTo, employeeId, departmentId });
  };

  const applyPreset = (preset: 'today' | 'week' | 'month') => {
    const today = new Date();
    let from: Date;
    if (preset === 'today') from = today;
    else if (preset === 'week') from = startOfWeekSunday(today);
    else from = startOfMonth(today);
    onChange({
      dateFrom: toYmd(from),
      dateTo: toYmd(today),
      employeeId,
      departmentId,
    });
  };

  // Disable end-date cells beyond +366 days from current `dateFrom`.
  const maxToDate = useMemo(() => {
    const m = new Date(fromDate);
    m.setDate(m.getDate() + ATTENDANCE_MAX_RANGE_DAYS);
    return m;
  }, [fromDate]);

  return (
    <div className="flex flex-wrap items-end gap-2">
      {/* From */}
      <Popover>
        <PopoverTrigger
          className={cn(buttonVariants({ variant: 'outline' }), 'justify-start font-normal', !dateFrom && 'text-muted-foreground')}
        >
          <CalendarIcon className="me-2 h-4 w-4" aria-hidden="true" />
          <span className="text-muted-foreground me-2 text-xs">{t('from')}</span>
          {formatDate(dateFrom, locale)}
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar mode="single" selected={fromDate} onSelect={setFrom} />
        </PopoverContent>
      </Popover>

      {/* To */}
      <Popover>
        <PopoverTrigger
          className={cn(buttonVariants({ variant: 'outline' }), 'justify-start font-normal', !dateTo && 'text-muted-foreground')}
        >
          <CalendarIcon className="me-2 h-4 w-4" aria-hidden="true" />
          <span className="text-muted-foreground me-2 text-xs">{t('to')}</span>
          {formatDate(dateTo, locale)}
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={toDate}
            onSelect={setTo}
            disabled={(date) => date < fromDate || date > maxToDate}
          />
        </PopoverContent>
      </Popover>

      {/* Presets */}
      <Button variant="ghost" size="sm" onClick={() => applyPreset('today')}>
        {t('preset_today')}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => applyPreset('week')}>
        {t('preset_this_week')}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => applyPreset('month')}>
        {t('preset_this_month')}
      </Button>

      {/* Department */}
      <Select
        value={departmentId ?? SPECIAL_DEPT_ALL}
        onValueChange={(v) =>
          onChange({
            dateFrom,
            dateTo,
            employeeId,
            departmentId: v === SPECIAL_DEPT_ALL ? null : v,
          })
        }
      >
        <SelectTrigger className="w-full min-w-[12rem] sm:w-auto">
          <SelectValue placeholder={t('department_placeholder')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SPECIAL_DEPT_ALL}>{t('department_placeholder')}</SelectItem>
          {(departments ?? []).map((d) => (
            <SelectItem key={d.id} value={d.id}>
              {d.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Employee */}
      <EmployeeFilterCombobox
        value={employeeId}
        onChange={(id) =>
          onChange({ dateFrom, dateTo, employeeId: id, departmentId })
        }
      />
    </div>
  );
}
