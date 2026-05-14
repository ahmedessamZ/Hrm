'use client';

import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import type { JiraStatus, JiraStatusCategory } from '@hrm/types';

const STATUS_VARIANT: Record<JiraStatusCategory, 'default' | 'secondary' | 'outline'> = {
  to_do: 'secondary',
  in_progress: 'default',
  done: 'outline',
};

const KNOWN_CATEGORIES = new Set<string>(['to_do', 'in_progress', 'done']);

interface JiraStatusBadgeProps {
  status: JiraStatus;
}

export function JiraStatusBadge({ status }: JiraStatusBadgeProps) {
  const t = useTranslations('portalJira');
  const variant = STATUS_VARIANT[status.category as JiraStatusCategory] ?? 'secondary';
  const label = KNOWN_CATEGORIES.has(status.category)
    ? t(`status.${status.category as JiraStatusCategory}`)
    : status.name;
  return <Badge variant={variant}>{label}</Badge>;
}
