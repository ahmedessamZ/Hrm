'use client';

import { useTranslations } from 'next-intl';
import { CalendarDays } from 'lucide-react';
import { usePortalUpcomingHolidays } from '@/lib/hooks/portal/usePortalHolidays';
import { formatDate } from '@/lib/date';
import { useLocale } from 'next-intl';

export function NextHolidayCard() {
  const t = useTranslations('portalHome');
  const locale = useLocale();
  const { data } = usePortalUpcomingHolidays();
  const holidays = data?.data ?? [];

  // Find closest upcoming holiday within 30 days
  const today = new Date();
  const cutoff = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
  const next = holidays.find((h) => {
    const d = new Date(h.date);
    return d >= today && d <= cutoff;
  });

  if (!next) {
    return (
      <div className="rounded-xl border border-border bg-card p-4 flex items-start gap-3">
        <CalendarDays className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium">{t('nextHoliday')}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{t('noUpcomingHoliday')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4 flex items-start gap-3">
      <CalendarDays className="h-5 w-5 text-primary mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <p className="text-sm font-medium">{t('nextHoliday')}</p>
        <p className="font-semibold mt-0.5">{next.name}</p>
        <p className="text-xs text-muted-foreground">{formatDate(next.date, locale)}</p>
      </div>
    </div>
  );
}
