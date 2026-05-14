'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatDate } from '@/lib/date';
import type { AdminAssetResource } from '@hrm/types';

interface Props {
  asset: AdminAssetResource;
  onClick?: () => void;
}

export function AssetMobileCard({ asset, onClick }: Props) {
  const t = useTranslations('assets');
  const locale = useLocale();

  return (
    <Card
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      tabIndex={onClick ? 0 : undefined}
      role={onClick ? 'button' : undefined}
      className={
        onClick
          ? 'focus-visible:ring-ring cursor-pointer focus-visible:outline-none focus-visible:ring-2'
          : undefined
      }
    >
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{asset.name}</div>
            <div className="text-muted-foreground font-mono text-xs">
              {asset.serial_number}
            </div>
          </div>
          <StatusBadge
            status={asset.status}
            label={t(`status.${asset.status}`)}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <div className="text-muted-foreground">{t('columns.category')}</div>
            <div>{asset.category}</div>
          </div>
          <div>
            <div className="text-muted-foreground">
              {t('columns.condition')}
            </div>
            <div>
              <StatusBadge
                status={asset.condition}
                label={t(`condition.${asset.condition}`)}
              />
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">
              {t('columns.purchaseDate')}
            </div>
            <div>
              {asset.purchase_date
                ? formatDate(asset.purchase_date, locale)
                : '—'}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">{t('columns.assignee')}</div>
            <div>
              {asset.assigned_to ? (
                <span>
                  {asset.assigned_to.name}{' '}
                  <span className="text-muted-foreground font-mono">
                    {asset.assigned_to.employee_id}
                  </span>
                </span>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
