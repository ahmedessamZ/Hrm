'use client';

import { useTranslations, useLocale } from 'next-intl';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatDate } from '@/lib/date';
import { formatCurrency } from '@/lib/format';
import type { AdminAssetResource } from '@hrm/types';

interface Props {
  asset: AdminAssetResource;
}

export function AssetDetailCard({ asset }: Props) {
  const t = useTranslations('assets');
  const locale = useLocale();

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{asset.name}</h2>
            <div className="text-muted-foreground mt-1 font-mono text-xs">
              {asset.asset_id} · {asset.serial_number}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge
              status={asset.status}
              label={t(`status.${asset.status}`)}
            />
            <StatusBadge
              status={asset.condition}
              label={t(`condition.${asset.condition}`)}
            />
          </div>
        </div>
        {asset.description && (
          <p className="text-muted-foreground text-sm">{asset.description}</p>
        )}
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          <DetailField label={t('columns.category')} value={asset.category} />
          {asset.brand && (
            <DetailField label={t('form.brand')} value={asset.brand} />
          )}
          {asset.model && (
            <DetailField label={t('form.model')} value={asset.model} />
          )}
          {asset.location && (
            <DetailField label={t('form.location')} value={asset.location} />
          )}
          {asset.purchase_date && (
            <DetailField
              label={t('columns.purchaseDate')}
              value={formatDate(asset.purchase_date, locale)}
            />
          )}
          {asset.purchase_cost != null && (
            <DetailField
              label={t('form.purchaseCost')}
              value={formatCurrency(asset.purchase_cost, locale)}
            />
          )}
          {asset.warranty_expires_at && (
            <DetailField
              label={t('form.warrantyExpiry')}
              value={formatDate(asset.warranty_expires_at, locale)}
            />
          )}
        </div>

        <hr className="border-border" />

        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {t('detail.assignment')}
          </h3>
          {asset.assigned_to ? (
            <div className="mt-2 flex items-center justify-between gap-3">
              <div>
                <div className="font-medium">{asset.assigned_to.name}</div>
                <div className="text-muted-foreground font-mono text-xs">
                  {asset.assigned_to.employee_id}
                </div>
                {asset.assigned_at && (
                  <div className="text-muted-foreground text-xs">
                    {t('detail.assignedAt', {
                      date: formatDate(asset.assigned_at, locale),
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              {t('detail.unassigned')}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function DetailField({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-muted-foreground text-xs">{label}</div>
      <div className="mt-1 text-sm">{value}</div>
    </div>
  );
}
