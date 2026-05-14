'use client';

import { useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import { SearchInput } from '@/components/shared/SearchInput';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { DepartmentListItem } from '@hrm/types';

const ALL = '__all__';

interface PositionFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  departmentId: string | undefined;
  onDepartmentIdChange: (value: string | undefined) => void;
  status: string;
  onStatusChange: (value: string) => void;
  departments: DepartmentListItem[];
  onReset?: () => void;
}

export function PositionFilters({
  search,
  onSearchChange,
  departmentId,
  onDepartmentIdChange,
  status,
  onStatusChange,
  departments,
  onReset,
}: PositionFiltersProps) {
  const t = useTranslations('positions');
  const tc = useTranslations('common');

  const hasFilters = !!search || !!departmentId || (status !== 'all' && !!status);

  return (
    <div className="flex flex-wrap gap-2">
      <div className="min-w-56 flex-1">
        <SearchInput
          value={search}
          onChange={onSearchChange}
          placeholder={t('search_placeholder')}
        />
      </div>

      <Select
        value={departmentId ?? ALL}
        onValueChange={(v: string | null) => onDepartmentIdChange(!v || v === ALL ? undefined : v)}
      >
        <SelectTrigger className="w-48">
          <SelectValue>
            {(value: string | null) => {
              if (!value || value === ALL) return t('filter_department_all');
              return departments.find((d) => d.id === value)?.name ?? t('filter_department_all');
            }}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t('filter_department_all')}</SelectItem>
          {departments.map((d) => (
            <SelectItem key={d.id} value={d.id}>
              {d.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={status} onValueChange={(v: string | null) => onStatusChange(v ?? 'all')}>
        <SelectTrigger className="w-40">
          <SelectValue>
            {(value: string | null) => {
              if (!value || value === 'all') return t('filter_status_all');
              return value === 'true' ? t('filter_status_active') : t('filter_status_inactive');
            }}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t('filter_status_all')}</SelectItem>
          <SelectItem value="true">{t('filter_status_active')}</SelectItem>
          <SelectItem value="false">{t('filter_status_inactive')}</SelectItem>
        </SelectContent>
      </Select>

      {hasFilters && onReset && (
        <Button variant="ghost" size="sm" onClick={onReset} className="h-8 gap-1 text-muted-foreground">
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          {tc('clear_filters')}
        </Button>
      )}
    </div>
  );
}
