import { getTranslations } from 'next-intl/server';
import { AzureUserDetailClient } from './azure-user-detail-client';

interface Props {
  params: Promise<{ mappingId: string }>;
}

export default async function AzureUserDetailPage({ params }: Props) {
  const t = await getTranslations('azure');
  const { mappingId } = await params;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-foreground">{t('userDetailTitle')}</h1>
      </header>
      <AzureUserDetailClient mappingId={mappingId} />
    </div>
  );
}
