import { getTranslations } from 'next-intl/server';
import { CheckInOutCard } from '@/components/portal/home/CheckInOutCard';
import { TodayStatsBand } from '@/components/portal/home/TodayStatsBand';
import { QuickStats } from '@/components/portal/home/QuickStats';
import { RecentActivity } from '@/components/portal/home/RecentActivity';
import { NextHolidayCard } from '@/components/portal/home/NextHolidayCard';
import { AttendanceHistoryTable } from '@/components/portal/home/AttendanceHistoryTable';

export async function generateMetadata() {
  const t = await getTranslations('portal.nav');
  return { title: t('home') };
}

export default async function PortalHomePage() {
  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      <CheckInOutCard />
      <TodayStatsBand />
      <QuickStats />
      <RecentActivity />
      <NextHolidayCard />
      <AttendanceHistoryTable />
    </div>
  );
}
