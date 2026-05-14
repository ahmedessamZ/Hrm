import { getTranslations } from 'next-intl/server';
import { PortalDocumentList } from '@/components/portal/documents/PortalDocumentList';

export async function generateMetadata() {
  const t = await getTranslations('portalDocuments');
  return { title: t('title') };
}

export default function PortalDocumentsPage() {
  return <PortalDocumentList />;
}
