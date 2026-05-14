import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DocumentsPageClient } from './documents-page-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('documents');
  return { title: t('title') };
}

export default async function DocumentsPage() {
  const t = await getTranslations('documents');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('subtitle')}</p>
      </div>
      <DocumentsPageClient />
    </div>
  );
}
