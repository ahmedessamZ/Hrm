'use client';

import { useTranslations } from 'next-intl';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { useReturnAsset } from '@/lib/hooks/dashboard/useAssets';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assetId: string;
  assigneeName: string;
}

export function ReturnDialog({ open, onOpenChange, assetId, assigneeName }: Props) {
  const t = useTranslations('assets.return');
  const mutation = useReturnAsset();

  const handleConfirm = () => {
    mutation.mutate(assetId, {
      onSuccess: () => {
        onOpenChange(false);
      },
    });
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('title')}
      description={t('message', { employee: assigneeName })}
      confirmLabel={t('confirm')}
      onConfirm={handleConfirm}
      isLoading={mutation.isPending}
    />
  );
}
