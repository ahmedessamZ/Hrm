'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { AssetForm } from '@/components/dashboard/assets/AssetForm';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import {
  useAsset,
  useUpdateAsset,
} from '@/lib/hooks/dashboard/useAssets';
import type { UpdateAssetDto } from '@hrm/dto';

interface Props {
  id: string;
}

export function EditAssetClient({ id }: Props) {
  const t = useTranslations('assets');
  const router = useRouter();
  const { data: asset, isLoading, isError } = useAsset(id);
  const mutation = useUpdateAsset(id);

  const handleSubmit = (data: UpdateAssetDto) => {
    mutation.mutate(data, {
      onSuccess: () => {
        // Success toast fires inside useUpdateAsset for consistency with the
        // other asset mutation hooks; this onSuccess only handles routing.
        router.push(`/assets/${id}`);
      },
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <LoadingSpinner size="lg" />
      </div>
    );
  }
  if (isError || !asset) {
    return <p className="text-muted-foreground">{t('detail.notFound')}</p>;
  }

  return (
    <AssetForm
      mode="edit"
      defaultValues={asset}
      onSubmit={handleSubmit}
      isLoading={mutation.isPending}
    />
  );
}
