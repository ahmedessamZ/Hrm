'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, X } from 'lucide-react';
import { usePortalQrCheckIn } from '@/lib/hooks/portal/usePortalAttendance';
import { useUIStore } from '@/stores/ui';
import { ApiError } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface QrScannerDialogProps {
  open: boolean;
  onClose: () => void;
}

export function QrScannerDialog({ open, onClose }: QrScannerDialogProps) {
  const t = useTranslations('portalHome');
  const pushToast = useUIStore((s) => s.pushToast);
  const qrCheckIn = usePortalQrCheckIn();
  const scannerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const scannerInstanceRef = useRef<any>(null);

  useEffect(() => {
    if (!open || !scannerRef.current) return;

    let stopped = false;

    async function start() {
      setError(null);
      setScanning(true);
      try {
        const { Html5QrcodeScanner } = await import('html5-qrcode');
        if (stopped) return;

        const scanner = new Html5QrcodeScanner(
          'qr-scanner-region',
          { fps: 10, qrbox: { width: 250, height: 250 } },
          false,
        );
        scannerInstanceRef.current = scanner;

        scanner.render(
          async (decoded) => {
            if (stopped) return;
            await scanner.clear();
            scannerInstanceRef.current = null;
            setScanning(false);

            try {
              await qrCheckIn.mutateAsync(decoded);
              pushToast({ variant: 'success', title: t('qrSuccess') });
              onClose();
            } catch (err) {
              const msg = err instanceof ApiError ? err.message : t('qrError');
              setError(msg);
              pushToast({ variant: 'error', title: msg });
            }
          },
          () => {
            // Scan error is expected — QR code not yet in frame
          },
        );
      } catch {
        if (!stopped) setError(t('qrCameraError'));
        setScanning(false);
      }
    }

    start();

    return () => {
      stopped = true;
      scannerInstanceRef.current?.clear().catch(() => null);
      scannerInstanceRef.current = null;
      setScanning(false);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleClose() {
    scannerInstanceRef.current?.clear().catch(() => null);
    scannerInstanceRef.current = null;
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('qrScannerTitle')}</DialogTitle>
        </DialogHeader>

        {error ? (
          <div className="space-y-4 py-2">
            <p className="text-sm text-destructive text-center">{error}</p>
            <Button variant="outline" className="w-full" onClick={handleClose}>
              <X className="me-2 h-4 w-4" aria-hidden="true" />
              Close
            </Button>
          </div>
        ) : (
          <div className="py-2">
            {scanning && (
              <p className="text-xs text-center text-muted-foreground mb-2">{t('qrScanning')}</p>
            )}
            <div id="qr-scanner-region" ref={scannerRef} />
            {qrCheckIn.isPending && (
              <div className="flex items-center justify-center gap-2 mt-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm text-muted-foreground">{t('checkingIn')}</span>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
