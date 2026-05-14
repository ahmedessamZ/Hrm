'use client';

import { useTranslations } from 'next-intl';
import { useLocale } from 'next-intl';
import { MoreHorizontal, QrCode } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { useQrCodeList, useDeactivateQrCode } from '@/lib/hooks/dashboard/useQrCodes';
import { formatDateTime } from '@/lib/date';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import type { QrCodeResource } from '@hrm/types';

export function QrCodeTable() {
  const t = useTranslations('qrCodes');
  const locale = useLocale();
  const { data, isLoading } = useQrCodeList({ per_page: 20 });
  const codes = data?.data ?? [];
  const deactivate = useDeactivateQrCode();
  const [deactivateTarget, setDeactivateTarget] = useState<QrCodeResource | null>(null);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span role="status" aria-label="Loading" className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
      </div>
    );
  }

  if (codes.length === 0) {
    return <EmptyState icon={QrCode} title={t('noCodes')} />;
  }

  return (
    <>
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/50">
            <tr>
              <th className="ps-4 py-3 text-start text-xs font-medium text-muted-foreground">{t('table.code')}</th>
              <th className="px-3 py-3 text-start text-xs font-medium text-muted-foreground hidden sm:table-cell">{t('table.generatedBy')}</th>
              <th className="px-3 py-3 text-start text-xs font-medium text-muted-foreground">{t('table.expiresAt')}</th>
              <th className="px-3 py-3 text-start text-xs font-medium text-muted-foreground">{t('table.status')}</th>
              <th className="pe-4 py-3 w-12"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {codes.map((qr) => (
              <tr key={qr.id} className="hover:bg-muted/30 transition-colors">
                <td className="ps-4 py-3 font-mono text-xs text-muted-foreground truncate max-w-[120px]">
                  {qr.code.slice(0, 16)}...
                </td>
                <td className="px-3 py-3 text-muted-foreground hidden sm:table-cell">
                  {qr.generated_by.name}
                </td>
                <td className="px-3 py-3 text-muted-foreground text-xs">
                  {formatDateTime(qr.expires_at, locale)}
                </td>
                <td className="px-3 py-3">
                  <Badge variant={qr.is_active && !qr.is_expired ? 'default' : 'secondary'}>
                    {qr.is_active && !qr.is_expired ? t('status.active') : t('status.inactive')}
                  </Badge>
                </td>
                <td className="pe-4 py-3 text-end">
                  {qr.is_active && !qr.is_expired && (
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'h-8 w-8')}
                        aria-label={t('actions.menu')}
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onClick={() => setDeactivateTarget(qr)}
                        >
                          {t('actions.deactivate')}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {deactivateTarget && (
        <ConfirmDialog
          open
          onOpenChange={(o) => { if (!o) setDeactivateTarget(null); }}
          title={t('deactivateTitle')}
          description={t('deactivateDescription')}
          confirmLabel={t('actions.deactivate')}
          variant="destructive"
          onConfirm={() => {
            deactivate.mutate(deactivateTarget.id, {
              onSuccess: () => setDeactivateTarget(null),
            });
          }}
          isLoading={deactivate.isPending}
        />
      )}
    </>
  );
}
