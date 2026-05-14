'use client';

import { useTranslations } from 'next-intl';
import { useLocale } from 'next-intl';
import { Package } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { usePortalMyAssets } from '@/lib/hooks/portal/usePortalAssets';
import { formatDate } from '@/lib/date';

const CONDITION_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  new_condition: 'default',
  good: 'outline',
  fair: 'secondary',
  poor: 'destructive',
};

export function PortalAssetList() {
  const t = useTranslations('portalAssets');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const { data, isLoading } = usePortalMyAssets({ per_page: 50 });
  const assets = data?.data ?? [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span role="status" aria-label={tCommon('loading')} className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{t('title')}</h1>

      {assets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <p className="text-sm text-muted-foreground">{t('noAssets')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {assets.map((asset) => (
            <div key={asset.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <Package className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-medium text-sm">{asset.name}</p>
                    <p className="text-xs text-muted-foreground">{asset.asset_id}</p>
                  </div>
                </div>
                <Badge variant={CONDITION_VARIANT[asset.condition] ?? 'secondary'}>
                  {t(`condition.${asset.condition}`)}
                </Badge>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                {asset.category && (
                  <span>{t('category')}: <span className="text-foreground">{asset.category}</span></span>
                )}
                <span>{t('assignedDate')}: <span className="text-foreground">{formatDate(asset.assigned_at, locale)}</span></span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
