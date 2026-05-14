import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EditAssetClient } from './edit-asset-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('assets.form');
  return { title: t('editTitle') };
}

export default async function EditAssetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const t = await getTranslations('assets.form');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('editTitle')}</h1>
        <p className="text-muted-foreground">{t('editSubtitle')}</p>
      </div>
      <EditAssetClient id={id} />
    </div>
  );
}
