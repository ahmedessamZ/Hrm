import { getLocale } from 'next-intl/server';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { getCurrentAdmin } from '@/lib/api/auth-me';
import { AnalyticsOverview } from '@/components/dashboard/overview/AnalyticsOverview';
import { HeroBand } from '@/components/dashboard/overview/HeroBand';
import { StatGrid } from '@/components/dashboard/overview/StatGrid';
import { UpcomingBirthdaysCard } from '@/components/dashboard/overview/UpcomingBirthdaysCard';
import type { AdminOverviewData, ApiResponse } from '@hrm/types';

export default async function DashboardPage() {
  const locale = await getLocale();

  const [overviewRes, user] = await Promise.all([
    serverApiFetch<ApiResponse<AdminOverviewData>>('/admin/analytics/overview', {}, locale).catch(
      () => null,
    ),
    getCurrentAdmin(locale),
  ]);

  const overview = overviewRes?.data ?? null;

  return (
    <AnalyticsOverview>
      <div className="space-y-6">
        {user && <HeroBand overview={overview} user={user} />}
        <StatGrid overview={overview} />
        {overview && overview.upcoming_birthdays.length > 0 && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <UpcomingBirthdaysCard birthdays={overview.upcoming_birthdays} />
          </div>
        )}
      </div>
    </AnalyticsOverview>
  );
}
