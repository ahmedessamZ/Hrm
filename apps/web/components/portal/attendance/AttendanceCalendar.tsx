'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import type { AttendanceResource } from '@hrm/types';

// ─── local types ────────────────────────────────────────────────────────────

interface HolidayResource {
  id: string;
  name: string;
  date: string; // 'YYYY-MM-DD'
  is_recurring: boolean;
  created_at: string;
}

export interface AttendanceCalendarProps {
  month: string; // 'YYYY-MM'
  records: AttendanceResource[];
  holidays: HolidayResource[];
  onDaySelect?: (date: string) => void; // 'YYYY-MM-DD'
  selectedDate?: string;
}

// ─── status types ───────────────────────────────────────────────────────────

type DayStatus = 'present' | 'late' | 'absent' | 'holiday' | 'weekend' | 'future';

const STATUS_CLASSES: Record<DayStatus, string> = {
  present: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  late: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
  absent: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  holiday: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  weekend: 'bg-muted text-muted-foreground',
  future: 'text-muted-foreground/40',
} as const;

// ─── helpers ────────────────────────────────────────────────────────────────

function todayString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDayStatus(
  dateStr: string,
  today: string,
  holidaySet: Set<string>,
  recordMap: Map<string, AttendanceResource>,
): DayStatus {
  // Priority 1: holiday
  if (holidaySet.has(dateStr)) return 'holiday';

  // Priority 2: future
  if (dateStr > today) return 'future';

  // Priority 3: weekend (0=Sun, 6=Sat)
  const dow = new Date(dateStr).getDay();
  if (dow === 0 || dow === 6) return 'weekend';

  // Priority 4: attendance record exists
  const record = recordMap.get(dateStr);
  if (record) {
    return record.is_late ? 'late' : 'present';
  }

  // Priority 5: absent (past working day with no record)
  return 'absent';
}

// ─── component ──────────────────────────────────────────────────────────────

export function AttendanceCalendar({
  month,
  records,
  holidays,
  onDaySelect,
  selectedDate,
}: AttendanceCalendarProps){
  const t = useTranslations('portalHome');

  // Build lookup structures
  const holidaySet = new Set(holidays.map((h) => h.date));
  const recordMap = new Map(records.map((r) => [r.date, r]));
  const today = todayString();

  // Month grid generation
  const [year, monthIdx] = month.split('-').map(Number);
  const firstDay = new Date(year!, (monthIdx ?? 1) - 1, 1);
  const lastDay = new Date(year!, monthIdx ?? 1, 0);
  const daysInMonth = lastDay.getDate();
  // Convert Sun=0..Sat=6 → Mon=0..Sun=6
  const startOffset = (firstDay.getDay() + 6) % 7;

  // Day-of-week header keys in Mon–Sun order
  const DOW_KEYS: Array<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'> = [
    'mon',
    'tue',
    'wed',
    'thu',
    'fri',
    'sat',
    'sun',
  ];

  return (
    <div className="w-full">
      {/* Day-of-week headers */}
      <div className="grid grid-cols-7 gap-1 mb-1">
        {DOW_KEYS.map((key) => (
          <div
            key={key}
            className="flex items-center justify-center text-xs font-medium text-muted-foreground py-1"
          >
            {t(`historyTabs.dayOfWeek.${key}`)}
          </div>
        ))}
      </div>

      {/* Day cells grid */}
      <div className="grid grid-cols-7 gap-1">
        {/* Empty cells before first day of month */}
        {Array.from({ length: startOffset }).map((_, i) => (
          <div key={`empty-${i}`} />
        ))}

        {/* Day cells */}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const dayNum = i + 1;
          const dayStr = String(dayNum).padStart(2, '0');
          const monthStr = String(monthIdx).padStart(2, '0');
          const dateStr = `${year}-${monthStr}-${dayStr}`;
          const status = getDayStatus(dateStr, today, holidaySet, recordMap);
          const isToday = dateStr === today;
          const isSelected = dateStr === selectedDate;

          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => onDaySelect?.(dateStr)}
              className={cn(
                'min-h-[44px] min-w-0 rounded-md flex items-center justify-center text-sm cursor-pointer transition-colors',
                STATUS_CLASSES[status],
                isToday && 'ring-2 ring-primary',
                isSelected && 'ring-2 ring-accent-foreground',
              )}
              aria-label={dateStr}
              aria-pressed={isSelected}
            >
              {dayNum}
            </button>
          );
        })}
      </div>
    </div>
  );
}
