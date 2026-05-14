import { getTranslations } from 'next-intl/server';
import { PortalAssetList } from '@/components/portal/assets/PortalAssetList';

export async function generateMetadata() {
  const t = await getTranslations('portalAssets');
  return { title: t('title') };
}

export default function PortalAssetsPage() {
  return <PortalAssetList />;
}
