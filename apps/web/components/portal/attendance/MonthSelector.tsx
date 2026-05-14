'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { currentMonth } from '@/lib/date';

// ─── helpers ────────────────────────────────────────────────────────────────

function addMonths(yyyyMM: string, delta: number): string {
  const [y, m] = yyyyMM.split('-').map(Number);
  const d = new Date(y!, (m ?? 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(yyyyMM: string, locale: string): string {
  const [y, m] = yyyyMM.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    new Date(y!, (m ?? 1) - 1, 1),
  );
}

// ─── component ──────────────────────────────────────────────────────────────

interface MonthSelectorProps {
  month: string;
  onChange: (m: string) => void;
  maxMonth?: string;
}

export function MonthSelector({ month, onChange, maxMonth }: MonthSelectorProps){
  const locale = useLocale();
  const t = useTranslations('portalAttendance');

  const effectiveMax = maxMonth ?? currentMonth();
  const minMonth = addMonths(currentMonth(), -12);

  const isPrevDisabled = month <= minMonth;
  const isNextDisabled = month >= effectiveMax;

  return (
    <div className="flex items-center justify-between gap-4">
      <Button
        variant="ghost"
        size="icon"
        className={cn('min-h-[44px] min-w-[44px]')}
        disabled={isPrevDisabled}
        onClick={() => onChange(addMonths(month, -1))}
        aria-label={t('prevMonth')}
      >
        <ChevronLeft className="rtl:rotate-180" />
      </Button>

      <span className="flex-1 text-center text-sm font-semibold">
        {monthLabel(month, locale)}
      </span>

      <Button
        variant="ghost"
        size="icon"
        className={cn('min-h-[44px] min-w-[44px]')}
        disabled={isNextDisabled}
        onClick={() => onChange(addMonths(month, 1))}
        aria-label={t('nextMonth')}
      >
        <ChevronRight className="rtl:rotate-180" />
      </Button>
    </div>
  );
}
