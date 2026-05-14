'use client';

import { useTranslations } from 'next-intl';
import { Calendar, FileText, PartyPopper } from 'lucide-react';
import { usePortalDashboard } from '@/lib/hooks/portal/usePortalAttendance';
import { usePortalUpcomingHolidays } from '@/lib/hooks/portal/usePortalHolidays';
import { diffDays, fromYmd } from '@/lib/date';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

const CARD_CLASS =
  'min-w-[160px] flex-shrink-0 lg:min-w-0 rounded-xl border border-border bg-card p-4 flex flex-col gap-2 min-h-11';

export function QuickStats() {
  const tqs = useTranslations('portalHome.quickStats');

  const dashboardQuery = usePortalDashboard();
  const holidaysQuery = usePortalUpcomingHolidays();

  if (dashboardQuery.isLoading) {
    return (
      <div className="flex gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-3 lg:overflow-x-visible">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="min-w-[160px] flex-shrink-0 lg:min-w-0 rounded-xl animate-pulse bg-muted h-24"
          />
        ))}
      </div>
    );
  }

  const dashboardData = dashboardQuery.data?.data;
  const pendingCount = dashboardData?.pending_requests_count ?? 0;
  const leaveAvailable = dashboardData?.balance_summary?.length
    ? dashboardData.balance_summary.reduce((sum, b) => sum + b.available, 0)
    : null;

  const holidays = holidaysQuery.data?.data ?? [];
  const today = new Date();
  const nextHoliday = holidays.find((h) => {
    const days = diffDays(today, fromYmd(h.date));
    return days >= 0 && days <= 30;
  });
  const nextHolidayDays = nextHoliday ? diffDays(today, fromYmd(nextHoliday.date)) : null;
  const showHoliday = nextHoliday !== undefined && nextHolidayDays !== null;

  return (
    <div className="flex gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-3 lg:overflow-x-visible">
      {/* Card 1 — Pending Requests (navigable) */}
      <Link
        href="/portal/requests"
        className={cn(CARD_CLASS, 'transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{tqs('pendingRequests')}</span>
          <FileText className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
        </div>
        <p className="text-2xl font-bold tabular-nums">{pendingCount}</p>
      </Link>

      {/* Card 2 — Leave Balance */}
      <div className={CARD_CLASS}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{tqs('leaveBalance')}</span>
          <Calendar className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
        </div>
        {leaveAvailable !== null ? (
          <p className="text-sm font-semibold">{tqs('daysRemaining', { count: leaveAvailable })}</p>
        ) : (
          <p className="text-sm text-muted-foreground">—</p>
        )}
      </div>

      {/* Card 3 — Next Holiday (hidden if none within 30 days) */}
      {showHoliday && (
        <div className={CARD_CLASS}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">{tqs('nextHoliday')}</span>
            <PartyPopper className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold truncate">{nextHoliday!.name}</p>
          <p className="text-xs text-muted-foreground">
            {nextHolidayDays === 0 ? tqs('today') : tqs('inDays', { count: nextHolidayDays! })}
          </p>
        </div>
      )}
    </div>
  );
}
