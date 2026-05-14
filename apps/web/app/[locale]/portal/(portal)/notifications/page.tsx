import { getTranslations } from 'next-intl/server';
import { PortalNotificationList } from '@/components/portal/notifications/PortalNotificationList';

export async function generateMetadata() {
  const t = await getTranslations('portalNotifications');
  return { title: t('title') };
}

export default function PortalNotificationsPage() {
  return <PortalNotificationList />;
}
