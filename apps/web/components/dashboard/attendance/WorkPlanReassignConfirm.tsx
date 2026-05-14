'use client';

import { useTranslations } from 'next-intl';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export interface ReassignmentDiffRow {
  employee_id: string;
  employee_name: string;
  current_plan_name: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rows: ReassignmentDiffRow[];
  onConfirm: () => void;
  isLoading?: boolean;
}

export function WorkPlanReassignConfirm({
  open,
  onOpenChange,
  rows,
  onConfirm,
  isLoading,
}: Props) {
  const t = useTranslations('work_plans.reassign_confirm');

  return (
    <AlertDialog open={open} onOpenChange={isLoading ? undefined : onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('title')}</AlertDialogTitle>
          <AlertDialogDescription>{t('body')}</AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="my-2 max-h-64 overflow-y-auto rounded-md border bg-muted/30 p-3 text-sm">
          {rows.map((r) => (
            <li key={r.employee_id} className="py-0.5">
              {t('row', {
                name: r.employee_name,
                current_plan: r.current_plan_name,
              })}
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLoading}>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isLoading}>
            {t('confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
