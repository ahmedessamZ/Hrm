'use client';

import { useSettings } from '@/lib/hooks/dashboard/useSettings';
import { LogoUploadVariantCard } from './LogoUploadVariantCard';

interface Props {
  disabled?: boolean;
}

export function LogoUpload({ disabled }: Props) {
  const { data } = useSettings();

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <LogoUploadVariantCard
        variant="light"
        currentFile={data?.logo_light ?? null}
        disabled={disabled}
      />
      <LogoUploadVariantCard
        variant="dark"
        currentFile={data?.logo_dark ?? null}
        disabled={disabled}
      />
    </div>
  );
}
