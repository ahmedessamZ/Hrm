import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Plus, Users, Briefcase } from 'lucide-react';
import type { AdminOverviewData } from '@hrm/types';
import type { AdminProfile } from '@hrm/types';

interface HeroBandProps {
  overview: AdminOverviewData | null;
  user: AdminProfile;
}

function getGreetingKey(name: string): { key: 'greeting_morning' | 'greeting_afternoon' | 'greeting_evening'; name: string } {
  const hour = new Date().getHours();
  if (hour < 12) return { key: 'greeting_morning', name };
  if (hour < 18) return { key: 'greeting_afternoon', name };
  return { key: 'greeting_evening', name };
}

export async function HeroBand({ overview, user }: HeroBandProps) {
  const t = await getTranslations('dashboard');
  const { key, name } = getGreetingKey(user.name);

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold text-foreground">{t(key, { name })}</h1>
        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Users className="h-4 w-4 text-primary" aria-hidden="true" />
            <span className="font-semibold text-foreground tabular-nums">
              {overview?.headcount ?? '—'}
            </span>
            {' '}{t('total_employees').toLowerCase()}
          </span>
          {overview && overview.open_positions > 0 && (
            <span className="flex items-center gap-1.5">
              <Briefcase className="h-4 w-4 text-status-warning-fg" aria-hidden="true" />
              <span className="font-semibold text-foreground tabular-nums">{overview.open_positions}</span>
              {' '}{t('open_positions').toLowerCase()}
            </span>
          )}
        </div>
      </div>

      <Link
        href="/requests"
        className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('new_request')}
      </Link>
    </div>
  );
}
