import { getTranslations } from 'next-intl/server';
import { RequestDetail } from '@/components/portal/requests/RequestDetail';

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata() {
  const t = await getTranslations('portalRequests');
  return { title: t('detail.title') };
}

export default async function RequestDetailPage({ params }: Props) {
  const { id } = await params;
  return <RequestDetail id={id} />;
}
