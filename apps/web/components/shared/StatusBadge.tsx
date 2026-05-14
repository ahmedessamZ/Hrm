import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

interface StatusBadgeProps {
  status: string;
  label: string;
  variant?: 'default' | 'outline';
  colorMap?: Record<string, string>;
}

const defaultColorMap: Record<string, string> = {
  active:       'bg-status-success text-status-success-fg',
  approved:     'bg-status-success text-status-success-fg',
  present:      'bg-status-success text-status-success-fg',
  open:         'bg-status-success text-status-success-fg',
  inactive:     'bg-status-error   text-status-error-fg',
  rejected:     'bg-status-error   text-status-error-fg',
  absent:       'bg-status-error   text-status-error-fg',
  closed:       'bg-status-error   text-status-error-fg',
  pending:      'bg-status-warning text-status-warning-fg',
  probation:    'bg-status-warning text-status-warning-fg',
  late:         'bg-status-warning text-status-warning-fg',
  draft:        'bg-status-warning text-status-warning-fg',
  on_leave:     'bg-status-info    text-status-info-fg',
  // Asset status
  available:    'bg-status-success text-status-success-fg',
  assigned:     'bg-status-info    text-status-info-fg',
  under_repair: 'bg-status-warning text-status-warning-fg',
  retired:      'bg-muted          text-muted-foreground',
  // Asset condition
  excellent:    'bg-status-success text-status-success-fg',
  good:         'bg-status-info    text-status-info-fg',
  fair:         'bg-status-warning text-status-warning-fg',
  poor:         'bg-status-error   text-status-error-fg',
  // Medical insurance status
  done:           'bg-status-success text-status-success-fg',
  not_applicable: 'bg-muted          text-muted-foreground',
  // M26: Holiday recurring + notification target type. NOTE: `inactive`
  // already maps to status-error above; M26 callers pass an explicit
  // `colorMap={{ inactive: 'bg-muted text-muted-foreground' }}` override
  // because a deactivated holiday isn't an "error" state.
  recurring:           'bg-status-info    text-status-info-fg',
  one_time:            'bg-muted          text-muted-foreground',
  target_all:          'bg-status-info    text-status-info-fg',
  target_department:   'bg-status-success text-status-success-fg',
  target_individual:   'bg-status-warning text-status-warning-fg',
};

export function StatusBadge({ status, label, variant = 'default', colorMap }: StatusBadgeProps) {
  const merged = { ...defaultColorMap, ...colorMap };
  const colorClass = merged[status];

  return (
    <Badge variant={variant} className={cn(colorClass, 'border-0')}>
      {label}
    </Badge>
  );
}
