import { getTranslations } from 'next-intl/server';
import { MyRequestsList } from '@/components/portal/requests/MyRequestsList';

export async function generateMetadata() {
  const t = await getTranslations('portalRequests');
  return { title: t('title') };
}

export default function PortalRequestsPage() {
  return <MyRequestsList />;
}
