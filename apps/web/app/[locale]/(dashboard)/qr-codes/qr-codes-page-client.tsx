'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QrCodeTable } from '@/components/dashboard/qr-codes/QrCodeTable';
import { QrCodeDialog } from '@/components/dashboard/qr-codes/QrCodeDialog';

export function QrCodesPageClient() {
  const t = useTranslations('qrCodes');
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('pageTitle')}</h1>
          <p className="text-muted-foreground text-sm">{t('pageSubtitle')}</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>
          <QrCode className="me-2 h-4 w-4" aria-hidden="true" />
          {t('generate')}
        </Button>
      </header>

      <QrCodeTable />

      <QrCodeDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  );
}
