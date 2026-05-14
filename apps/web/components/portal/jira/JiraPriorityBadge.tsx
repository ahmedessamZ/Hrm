'use client';

import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import type { JiraPriority } from '@hrm/types';

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline';

const PRIORITY_VARIANT: Record<string, BadgeVariant> = {
  Highest: 'destructive',
  High: 'destructive',
  Medium: 'outline',
  Low: 'secondary',
  Lowest: 'secondary',
};

const KNOWN_PRIORITIES = new Set(['Highest', 'High', 'Medium', 'Low', 'Lowest']);

interface JiraPriorityBadgeProps {
  priority: JiraPriority | null;
}

export function JiraPriorityBadge({ priority }: JiraPriorityBadgeProps) {
  const t = useTranslations('portalJira');
  if (!priority) return <span className="text-muted-foreground">—</span>;
  const variant = PRIORITY_VARIANT[priority.name] ?? 'secondary';
  const label = KNOWN_PRIORITIES.has(priority.name)
    ? t(`priority.${priority.name as 'Highest' | 'High' | 'Medium' | 'Low' | 'Lowest'}`)
    : priority.name;
  return <Badge variant={variant}>{label}</Badge>;
}
