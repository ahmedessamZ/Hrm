import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NewAssetClient } from './new-asset-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('assets.form');
  return { title: t('createTitle') };
}

export default async function NewAssetPage() {
  const t = await getTranslations('assets.form');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('createTitle')}</h1>
        <p className="text-muted-foreground">{t('createSubtitle')}</p>
      </div>
      <NewAssetClient />
    </div>
  );
}
