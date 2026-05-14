'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { EmployeeSelect } from '@/components/shared/EmployeeSelect';
import { useUpdateDocument } from '@/lib/hooks/dashboard/useDocuments';
import { useUIStore } from '@/stores/ui';
import type { DocumentResource } from '@hrm/types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: DocumentResource | null;
}

export function AssignDocumentDialog({ open, onOpenChange, document }: Props) {
  const t = useTranslations('documents.assignDialog');
  const tCommon = useTranslations('common');
  const pushToast = useUIStore((s) => s.pushToast);
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const mutation = useUpdateDocument(document?.id ?? '');

  useEffect(() => {
    if (open && document) {
      setEmployeeId(document.assigned_to?.id ?? null);
    }
  }, [open, document]);

  const handleConfirm = () => {
    if (!document) return;
    mutation.mutate(
      { assigned_to: employeeId },
      {
        onSuccess: () => {
          pushToast({ variant: 'success', title: t('success') });
          onOpenChange(false);
        },
        onError: () => {
          pushToast({ variant: 'error', title: t('error') });
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label>{t('selectEmployee')}</Label>
          <EmployeeSelect value={employeeId} onChange={setEmployeeId} full />
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={mutation.isPending}
          >
            {tCommon('cancel')}
          </Button>
          <Button onClick={handleConfirm} disabled={mutation.isPending}>
            {mutation.isPending ? <LoadingSpinner size="sm" /> : t('confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
