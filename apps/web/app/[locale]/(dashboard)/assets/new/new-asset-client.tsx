'use client';

import { useRouter } from '@/i18n/navigation';
import { AssetForm } from '@/components/dashboard/assets/AssetForm';
import { useCreateAsset } from '@/lib/hooks/dashboard/useAssets';
import type { CreateAssetDto } from '@hrm/dto';

export function NewAssetClient() {
  const router = useRouter();
  const mutation = useCreateAsset();

  const handleSubmit = (data: CreateAssetDto) => {
    mutation.mutate(data, {
      onSuccess: (asset) => {
        // Success toast fires inside useCreateAsset for consistency with the
        // other asset mutation hooks; this onSuccess only handles routing.
        router.push(`/assets/${asset.id}`);
      },
    });
  };

  return (
    <AssetForm
      mode="create"
      onSubmit={handleSubmit}
      isLoading={mutation.isPending}
    />
  );
}
