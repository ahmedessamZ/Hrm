import { getTranslations } from 'next-intl/server';
import { QrCodesPageClient } from './qr-codes-page-client';

export async function generateMetadata() {
  const t = await getTranslations('qrCodes');
  return { title: t('pageTitle') };
}

export default function QrCodesPage() {
  return <QrCodesPageClient />;
}
