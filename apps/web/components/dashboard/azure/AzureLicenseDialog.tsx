'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import type { AzureUserMappingResponse } from '@hrm/types';
import { useLicenseSkus, useUpdateLicenses } from '@/lib/hooks/dashboard/useAzure';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface Props {
  user: AzureUserMappingResponse;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AzureLicenseDialog({ user, open, onOpenChange }: Props) {
  const t = useTranslations('azure');
  const tCommon = useTranslations('common');
  const pushToast = useUIStore((s) => s.pushToast);
  const { data: skus } = useLicenseSkus();
  const updateMutation = useUpdateLicenses(user.id);

  const currentSkuIds = new Set(user.licenses.map((l) => l.sku_id));
  const [selectedSkuIds, setSelectedSkuIds] = useState<Set<string>>(new Set(currentSkuIds));

  function toggle(skuId: string) {
    setSelectedSkuIds((prev) => {
      const next = new Set(prev);
      if (next.has(skuId)) next.delete(skuId);
      else next.add(skuId);
      return next;
    });
  }

  async function handleSave() {
    const addLicenses = [...selectedSkuIds].filter((id) => !currentSkuIds.has(id));
    const removeLicenses = [...currentSkuIds].filter((id) => !selectedSkuIds.has(id));

    try {
      await updateMutation.mutateAsync({ addLicenses, removeLicenses });
      pushToast({ variant: 'success', title: t('manageLicenses') });
      onOpenChange(false);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : String(err);
      pushToast({ variant: 'error', title: message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('licenseTitle')}</DialogTitle>
        </DialogHeader>

        <div className="space-y-2 max-h-64 overflow-y-auto">
          {skus?.map((sku) => {
            const noSeats = sku.remaining === 0 && !currentSkuIds.has(sku.sku_id);
            return (
              <label
                key={sku.sku_id}
                className={`flex items-center justify-between gap-3 cursor-pointer rounded-md border border-border px-3 py-2 text-sm ${noSeats ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedSkuIds.has(sku.sku_id)}
                    onChange={() => !noSeats && toggle(sku.sku_id)}
                    disabled={noSeats}
                    className="h-4 w-4"
                  />
                  <span>{sku.display_name || sku.sku_part_number}</span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {noSeats
                    ? t('noSeatsAvailable')
                    : t('seatsRemaining', { remaining: sku.remaining })}
                </span>
              </label>
            );
          })}
        </div>

        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tCommon('cancel')}
          </Button>
          <Button disabled={updateMutation.isPending} onClick={handleSave}>
            {updateMutation.isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {tCommon('save')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
