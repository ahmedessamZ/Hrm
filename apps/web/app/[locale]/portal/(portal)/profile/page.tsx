import { getTranslations } from 'next-intl/server';
import { PortalProfileForm } from '@/components/portal/profile/PortalProfileForm';

export async function generateMetadata() {
  const t = await getTranslations('portalProfile');
  return { title: t('title') };
}

export default function PortalProfilePage() {
  return <PortalProfileForm />;
}
