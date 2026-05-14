import { getTranslations } from 'next-intl/server';
import { BalancePage } from '@/components/portal/requests/BalancePage';

export async function generateMetadata() {
  const t = await getTranslations('portalBalance');
  return { title: t('title') };
}

export default function PortalBalancePage() {
  return <BalancePage />;
}
