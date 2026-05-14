import { getTranslations } from 'next-intl/server';
import { Cake } from 'lucide-react';
import type { UpcomingBirthdayItem } from '@hrm/types';

interface UpcomingBirthdaysCardProps {
  birthdays: UpcomingBirthdayItem[];
}

export async function UpcomingBirthdaysCard({ birthdays }: UpcomingBirthdaysCardProps) {
  const t = await getTranslations('dashboard');

  return (
    <div className="flex flex-col rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-5 py-4">
        <Cake className="h-4 w-4 text-primary" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-foreground">{t('upcoming_birthdays')}</h2>
      </div>

      {birthdays.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground">{t('no_birthdays')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {birthdays.map((b) => (
            <li key={b.id} className="flex items-center justify-between px-5 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                  {b.name.charAt(0).toUpperCase()}
                </div>
                <span className="truncate text-sm font-medium text-foreground">{b.name}</span>
              </div>
              <span className="ms-3 shrink-0 text-xs text-muted-foreground">
                {b.days_until === 0
                  ? t('today')
                  : b.days_until === 1
                  ? t('birthday_tomorrow')
                  : t('birthday_days', { days: b.days_until })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
