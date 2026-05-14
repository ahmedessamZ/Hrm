'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Camera } from 'lucide-react';
import { EmployeeAvatar } from '@/components/portal/layout/EmployeeAvatar';
import { usePortalUploadAvatar } from '@/lib/hooks/portal/usePortalProfile';
import { useUIStore } from '@/stores/ui';

interface AvatarUploadProps {
  name: string;
  avatarUrl: string | null | undefined;
}

const ALLOWED_TYPES = ['image/jpeg', 'image/png'];
const MAX_SIZE = 2_097_152; // 2 MB

export function AvatarUpload({ name, avatarUrl }: AvatarUploadProps) {
  const t = useTranslations('portalProfile');
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = usePortalUploadAvatar();
  const pushToast = useUIStore((s) => s.pushToast);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setErrorMsg(t('avatar.invalidType'));
      e.target.value = '';
      return;
    }
    if (file.size > MAX_SIZE) {
      setErrorMsg(t('avatar.tooLarge'));
      e.target.value = '';
      return;
    }

    setErrorMsg(null);
    upload.mutate(file, {
      onSuccess: () => pushToast({ variant: 'success', title: t('avatarSuccess') }),
      onError: () => pushToast({ variant: 'error', title: t('avatarError') }),
    });
    e.target.value = '';
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        className="group relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => inputRef.current?.click()}
        disabled={upload.isPending}
        aria-label={t('changeAvatar')}
      >
        <EmployeeAvatar employee={{ name, avatarUrl: avatarUrl ?? null }} size={96} />
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Camera className="h-6 w-6 text-white" aria-hidden="true" />
        </span>
      </button>
      <button
        type="button"
        className="text-xs text-primary hover:underline"
        onClick={() => inputRef.current?.click()}
        disabled={upload.isPending}
      >
        {t('changeAvatar')}
      </button>
      {errorMsg && (
        <p className="text-xs text-destructive text-center">{errorMsg}</p>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        className="sr-only"
        onChange={handleFile}
        aria-hidden="true"
      />
    </div>
  );
}
