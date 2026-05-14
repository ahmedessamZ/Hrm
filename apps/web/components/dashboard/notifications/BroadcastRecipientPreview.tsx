'use client';

import { useTranslations } from 'next-intl';
import { Users } from 'lucide-react';
import { useRecipientCountForDepartments } from '@/lib/hooks/dashboard/useNotifications';
import { computeBroadcastRecipientPreview } from '@/lib/helpers/computeBroadcastRecipientPreview';
import type { BroadcastTargetMode } from '@/lib/types/broadcast-target';
import type { BroadcastTargetType } from './BroadcastTargetField';

interface Props {
  targetType: BroadcastTargetType;
  targetIds: string[];
}

export function BroadcastRecipientPreview({ targetType, targetIds }: Props) {
  // NOTE — counts are passed as raw numbers (not pre-formatted via
  // `formatNumber`) because next-intl ICU plural rules require a number to
  // pick the correct branch (`one`/`two`/`few`/`many`/`other`). The ICU
  // formatter itself handles locale-aware digit rendering inside `{count, …}`.
  const t = useTranslations('notifications.broadcast');

  const mode: BroadcastTargetMode =
    targetType === 'all'
      ? { kind: 'all' }
      : targetType === 'department'
      ? { kind: 'department', department_ids: targetIds }
      : { kind: 'individual', employee_ids: targetIds };

  const { data: deptTotal } = useRecipientCountForDepartments(
    targetType === 'department' ? targetIds : [],
  );

  const preview = computeBroadcastRecipientPreview(mode, deptTotal);

  let body: React.ReactNode = null;
  switch (preview.kind) {
    case 'all':
      body = t('recipientsAll');
      break;
    case 'department':
      if (preview.departments === 0) {
        body = null;
      } else if (preview.isLoading) {
        body = t('recipientsDepartmentsLoading', {
          departments: preview.departments,
        });
      } else {
        body = t('recipientsDepartments', {
          count: preview.total,
          departments: preview.departments,
        });
      }
      break;
    case 'individual':
      if (preview.total === 0) {
        body = null;
      } else {
        body = t('recipientsIndividuals', { count: preview.total });
      }
      break;
  }

  if (body === null) return null;

  return (
    <div className="flex items-center gap-2 rounded-md bg-muted/50 p-3 text-sm">
      <Users className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      <span>{body}</span>
    </div>
  );
}
