'use client';

import { useTranslations } from 'next-intl';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { useDeleteHoliday } from '@/lib/hooks/dashboard/useHolidays';
import type { HolidayResource } from '@hrm/types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  holiday: HolidayResource | null;
}

export function HolidayDeleteConfirm({ open, onOpenChange, holiday }: Props) {
  const td = useTranslations('holidays.delete');
  const del = useDeleteHoliday();

  const onConfirm = async () => {
    if (!holiday) return;
    try {
      await del.mutateAsync(holiday.id);
      onOpenChange(false);
    } catch {
      // toast already pushed by the hook
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={td('title')}
      description={td('message', { name: holiday?.name ?? '' })}
      confirmLabel={td('confirm')}
      variant="destructive"
      onConfirm={onConfirm}
      isLoading={del.isPending}
    />
  );
}
