import { getTranslations } from 'next-intl/server';
import { RequestWizard } from '@/components/portal/requests/RequestWizard';

export async function generateMetadata() {
  const t = await getTranslations('portalWizard');
  return { title: t('title') };
}

export default function NewRequestPage() {
  return <RequestWizard />;
}
