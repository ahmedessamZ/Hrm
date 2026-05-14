import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AssetDetailClient } from './asset-detail-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('assets');
  return { title: t('title') };
}

export default async function AssetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AssetDetailClient id={id} />;
}
