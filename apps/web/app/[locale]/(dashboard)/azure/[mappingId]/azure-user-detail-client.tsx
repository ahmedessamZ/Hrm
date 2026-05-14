'use client';

import { useTranslations } from 'next-intl';
import { useAzureUser } from '@/lib/hooks/dashboard/useAzure';
import { AzureUserDetail } from '@/components/dashboard/azure/AzureUserDetail';

interface Props {
  mappingId: string;
}

export function AzureUserDetailClient({ mappingId }: Props) {
  const t = useTranslations('azure');
  const tCommon = useTranslations('common');
  const { data, isLoading } = useAzureUser(mappingId);

  if (isLoading) {
    return (
      <div className="flex h-32 items-center justify-center text-muted-foreground text-sm" role="status">
        {tCommon('loading')}
      </div>
    );
  }

  if (!data) {
    return <p className="text-muted-foreground text-sm">{t('userNotFound')}</p>;
  }

  return <AzureUserDetail user={data} />;
}
