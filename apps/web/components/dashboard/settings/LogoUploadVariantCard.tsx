'use client';

import { useEffect, useRef, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ApiError } from '@/lib/api/client';
import { useDeleteLogo, useUploadLogo } from '@/lib/hooks/dashboard/useSettings';
import { useUIStore } from '@/stores/ui';
import { validateLogoFile } from '@/lib/validators/logo-file';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { cn } from '@/lib/utils';
import type { FileResource, LogoVariant } from '@hrm/types';

interface Props {
  variant: LogoVariant;
  currentFile: FileResource | null;
  disabled?: boolean;
}

const ACCEPT = '.jpg,.jpeg,.png,.svg,image/jpeg,image/png,image/svg+xml';

export function LogoUploadVariantCard({ variant, currentFile, disabled }: Props) {
  const t = useTranslations('settings.branding');
  const tConfirm = useTranslations('settings.deleteLogoConfirm');
  const tVariants = useTranslations('settings.variants');
  const pushToast = useUIStore((s) => s.pushToast);
  const inputRef = useRef<HTMLInputElement>(null);
  const [errorKey, setErrorKey] = useState<'tooLarge' | 'invalidType' | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const uploadMutation = useUploadLogo();
  const deleteMutation = useDeleteLogo();

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const previewUrl = localPreview ?? currentFile?.url ?? null;
  const busy = uploadMutation.isPending || deleteMutation.isPending;

  const handlePick = (file: File) => {
    const result = validateLogoFile(file);
    if (!result.ok) {
      setErrorKey(result.key);
      return;
    }
    setErrorKey(null);

    if (localPreview) URL.revokeObjectURL(localPreview);
    const objectUrl = URL.createObjectURL(file);
    setLocalPreview(objectUrl);

    uploadMutation.mutate(
      { variant, file },
      {
        onError: (err) => {
          if (localPreview) URL.revokeObjectURL(localPreview);
          setLocalPreview(null);
          pushToast({
            variant: 'error',
            title: t('errors.invalidType'),
            description: err instanceof ApiError ? err.message : undefined,
          });
        },
        onSuccess: () => {
          if (localPreview) URL.revokeObjectURL(localPreview);
          setLocalPreview(null);
        },
      }
    );
  };

  const confirmDelete = () => {
    if (!currentFile) return;
    deleteMutation.mutate(variant, {
      onError: (err) => {
        pushToast({
          variant: 'error',
          title: t('deleteLogo'),
          description: err instanceof Error ? err.message : undefined,
        });
      },
      onSettled: () => setConfirmOpen(false),
    });
  };

  const label = variant === 'light' ? t('lightLogo') : t('darkLogo');

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <div
        className={cn(
          'flex h-32 items-center justify-center rounded-lg border-2 border-dashed',
          variant === 'light'
            ? 'border-border bg-background'
            : 'border-border bg-foreground/95'
        )}
      >
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={label}
            className="max-h-full max-w-full object-contain p-3"
          />
        ) : (
          <p
            className={cn(
              'text-xs',
              variant === 'light' ? 'text-muted-foreground' : 'text-background/60'
            )}
          >
            {t('noLogo')}
          </p>
        )}
      </div>
      <p className="text-muted-foreground text-xs">{t('logoHint')}</p>
      {errorKey && (
        <p className="text-destructive text-sm" role="alert">
          {t(`errors.${errorKey}`)}
        </p>
      )}
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handlePick(file);
            e.target.value = '';
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="me-2 h-4 w-4" aria-hidden="true" />
          {uploadMutation.isPending ? t('uploadingLogo') : t('uploadLogo')}
        </Button>
        {currentFile && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || busy}
            onClick={() => setConfirmOpen(true)}
          >
            <Trash2 className="me-2 h-4 w-4" aria-hidden="true" />
            {deleteMutation.isPending ? t('deletingLogo') : t('deleteLogo')}
          </Button>
        )}
      </div>

      {currentFile && (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={tConfirm('title', { variant: tVariants(variant) })}
          description={tConfirm('description')}
          confirmLabel={tConfirm('confirm')}
          cancelLabel={tConfirm('cancel')}
          variant="destructive"
          onConfirm={confirmDelete}
          isLoading={deleteMutation.isPending}
        />
      )}
    </div>
  );
}
