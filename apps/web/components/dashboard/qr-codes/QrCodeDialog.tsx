'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useLocale } from 'next-intl';
import dynamic from 'next/dynamic';
import { Plus } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { useGenerateQrCode } from '@/lib/hooks/dashboard/useQrCodes';
import { formatDateTime } from '@/lib/date';
import type { QrCodeResource } from '@hrm/types';

const QRCodeSVG = dynamic(
  () => import('qrcode.react').then((m) => m.QRCodeSVG),
  { ssr: false },
);

interface QrCodeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QrCodeDialog({ open, onOpenChange }: QrCodeDialogProps) {
  const t = useTranslations('qrCodes');
  const locale = useLocale();
  const generate = useGenerateQrCode();

  const [expiresInHours, setExpiresInHours] = useState('10');
  const [generated, setGenerated] = useState<QrCodeResource | null>(null);

  function handleGenerate() {
    const hours = Math.max(1, Math.min(24, Number(expiresInHours) || 10));
    generate.mutate(
      { expires_in_hours: hours },
      {
        onSuccess: (res) => {
          if (res?.data) setGenerated(res.data);
        },
      },
    );
  }

  function handleClose(o: boolean) {
    if (!o) {
      setGenerated(null);
      setExpiresInHours('10');
    }
    onOpenChange(o);
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{generated ? t('generatedTitle') : t('generateTitle')}</DialogTitle>
        </DialogHeader>

        {!generated ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="expires_in_hours">{t('expiresInHours')}</Label>
              <Input
                id="expires_in_hours"
                type="number"
                min={1}
                max={24}
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">{t('expiresHint')}</p>
            </div>
            <Button
              className="w-full"
              onClick={handleGenerate}
              disabled={generate.isPending}
            >
              <Plus className="me-2 h-4 w-4" aria-hidden="true" />
              {generate.isPending ? t('generating') : t('generate')}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="rounded-xl border border-border p-4 bg-white">
              <QRCodeSVG value={generated.code} size={200} />
            </div>
            <div className="text-center text-xs text-muted-foreground space-y-1">
              <p>{t('expiresAt')}: {formatDateTime(generated.expires_at, locale)}</p>
              <p className="font-mono break-all text-[10px]">{generated.code.slice(0, 24)}...</p>
            </div>
            <Button variant="outline" className="w-full" onClick={() => handleClose(false)}>
              {t('close')}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
