'use client';

import { useState } from 'react';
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
import { useAssignAsset } from '@/lib/hooks/dashboard/useAssets';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assetId: string;
}

export function AssignDialog({ open, onOpenChange, assetId }: Props) {
  const t = useTranslations('assets.assign');
  const tCommon = useTranslations('common');
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const mutation = useAssignAsset();

  const handleConfirm = () => {
    if (!employeeId) return;
    mutation.mutate(
      { id: assetId, data: { employee_id: employeeId } },
      {
        onSuccess: () => {
          onOpenChange(false);
          setEmployeeId(null);
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setEmployeeId(null);
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label>{t('selectEmployee')}</Label>
          <EmployeeSelect
            value={employeeId}
            onChange={setEmployeeId}
            full
            clearable={false}
          />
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
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={!employeeId || mutation.isPending}
          >
            {mutation.isPending ? <LoadingSpinner size="sm" /> : t('confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
