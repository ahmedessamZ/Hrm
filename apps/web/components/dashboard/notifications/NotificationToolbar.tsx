'use client';

import { useTranslations } from 'next-intl';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchInput } from '@/components/shared/SearchInput';
import type {
  NotificationFilterState,
  NotificationType,
} from '@/lib/types/notification-filters';

interface Props {
  filters: NotificationFilterState;
  onFiltersChange: (filters: NotificationFilterState) => void;
}

const TYPES: NotificationType[] = ['announcement', 'reminder', 'alert', 'system'];

export function NotificationToolbar({ filters, onFiltersChange }: Props) {
  const t = useTranslations('notifications');
  const tFilters = useTranslations('notifications.filters');
  const tType = useTranslations('notifications.type');
  const tTarget = useTranslations('notifications.targetType');

  const setSearch = (search: string) =>
    onFiltersChange({ ...filters, search, page: 1 });
  const setType = (type: NotificationType | 'all') =>
    onFiltersChange({ ...filters, type, page: 1 });
  const setTargetType = (
    target_type: 'all' | 'department' | 'individual' | 'any',
  ) => onFiltersChange({ ...filters, target_type, page: 1 });

  return (
    <div className="space-y-3">
      <div className="max-w-md">
        <SearchInput
          value={filters.search}
          onChange={setSearch}
          placeholder={t('search')}
        />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground" htmlFor="notif-type-filter">
            {tFilters('type')}
          </Label>
          <Select
            value={filters.type}
            onValueChange={(v) => setType(v as NotificationType | 'all')}
          >
            <SelectTrigger id="notif-type-filter" className="h-9 w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{tFilters('allTypes')}</SelectItem>
              {TYPES.map((tp) => (
                <SelectItem key={tp} value={tp}>
                  {tType(tp)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground" htmlFor="notif-target-filter">
            {tFilters('targetType')}
          </Label>
          <Select
            value={filters.target_type}
            onValueChange={(v) =>
              setTargetType(v as 'all' | 'department' | 'individual' | 'any')
            }
          >
            <SelectTrigger id="notif-target-filter" className="h-9 w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">{tFilters('allTargets')}</SelectItem>
              <SelectItem value="all">{tTarget('all')}</SelectItem>
              <SelectItem value="department">{tTarget('department')}</SelectItem>
              <SelectItem value="individual">{tTarget('individual')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
