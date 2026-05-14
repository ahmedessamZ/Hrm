import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { AttendanceDashboard } from './AttendanceDashboard';

export async function generateMetadata() {
  const t = await getTranslations('portalAttendance');
  return { title: t('title') };
}

export default function AttendancePage() {
  return (
    <Suspense>
      <AttendanceDashboard />
    </Suspense>
  );
}
