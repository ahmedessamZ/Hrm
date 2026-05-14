'use client';

import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { SearchInput } from '@/components/shared/SearchInput';
import { useDepartments } from '@/lib/hooks/dashboard/useEmployees';
import type { HolidayFilterState } from '@/lib/types/holiday-filters';
import type { HolidayType } from '@hrm/types';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';

interface Props {
  filters: HolidayFilterState;
  onFiltersChange: (filters: HolidayFilterState) => void;
  onAdd: () => void;
  /** Pinned at mount (passed from page.tsx) to avoid midnight-Jan-1
   *  hydration drift. */
  currentYear: number;
}

const TYPES: HolidayType[] = ['public', 'religious', 'national', 'company'];
const ALL = '__all__';

export function HolidayToolbar({
  filters,
  onFiltersChange,
  onAdd,
  currentYear,
}: Props) {
  const t = useTranslations('holidays');
  const tFilters = useTranslations('holidays.filters');
  const tType = useTranslations('holidays.typeOptions');
  const { data: departments } = useDepartments();
  const { can } = usePermission();

  const yearOptions = [
    currentYear - 2,
    currentYear - 1,
    currentYear,
    currentYear + 1,
    currentYear + 2,
  ];

  const setSearch = (search: string) =>
    onFiltersChange({ ...filters, search, page: 1 });
  const setYear = (year: number) =>
    onFiltersChange({ ...filters, year, page: 1 });
  const setType = (type: HolidayType | 'all') =>
    onFiltersChange({ ...filters, type, page: 1 });
  const setRecurring = (value: boolean | undefined) =>
    onFiltersChange({ ...filters, is_recurring: value, page: 1 });
  const setDepartment = (department_id: string | undefined) =>
    onFiltersChange({ ...filters, department_id, page: 1 });
  const setIncludeInactive = (include_inactive: boolean) =>
    onFiltersChange({ ...filters, include_inactive, page: 1 });

  return (
    <div className="space-y-3">
      {/* Top row — search left, "Add Holiday" right */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1 max-w-md">
          <SearchInput
            value={filters.search}
            onChange={setSearch}
            placeholder={t('search')}
          />
        </div>
        {can(PERMISSIONS.HOLIDAYS_CREATE) && (
          <Button onClick={onAdd} className="self-start sm:self-auto">
            <Plus className="me-2 h-4 w-4" aria-hidden="true" />
            {t('add')}
          </Button>
        )}
      </div>

      {/* Filter row — wraps on small screens */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground" htmlFor="year-filter">
            {tFilters('year')}
          </Label>
          <Select
            value={String(filters.year)}
            onValueChange={(v) => setYear(Number(v))}
          >
            <SelectTrigger id="year-filter" className="h-9 w-28">
              <SelectValue placeholder={tFilters('year')} />
            </SelectTrigger>
            <SelectContent>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground" htmlFor="type-filter">
            {tFilters('type')}
          </Label>
          <Select
            value={filters.type}
            onValueChange={(v) => setType(v as HolidayType | 'all')}
          >
            <SelectTrigger id="type-filter" className="h-9 w-36">
              <SelectValue placeholder={tFilters('allTypes')} />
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
          <Label
            className="text-xs text-muted-foreground"
            htmlFor="recurring-filter"
          >
            {tFilters('recurring')}
          </Label>
          <Select
            value={
              filters.is_recurring === undefined
                ? ALL
                : filters.is_recurring
                ? 'recurring'
                : 'one_time'
            }
            onValueChange={(v) =>
              setRecurring(v === ALL ? undefined : v === 'recurring')
            }
          >
            <SelectTrigger id="recurring-filter" className="h-9 w-36">
              <SelectValue placeholder={tFilters('allRecurring')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{tFilters('allRecurring')}</SelectItem>
              <SelectItem value="recurring">{tFilters('recurringOnly')}</SelectItem>
              <SelectItem value="one_time">{tFilters('oneTimeOnly')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label
            className="text-xs text-muted-foreground"
            htmlFor="department-filter"
          >
            {tFilters('department')}
          </Label>
          <Select
            value={filters.department_id ?? ALL}
            onValueChange={(v) =>
              setDepartment(!v || v === ALL ? undefined : v)
            }
          >
            <SelectTrigger id="department-filter" className="h-9 w-44">
              <SelectValue placeholder={tFilters('allDepartments')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{tFilters('allDepartments')}</SelectItem>
              {(departments ?? []).map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2 pb-1">
          <Switch
            id="show-inactive"
            checked={filters.include_inactive}
            onCheckedChange={setIncludeInactive}
          />
          <Label htmlFor="show-inactive" className="text-sm">
            {tFilters('showInactive')}
          </Label>
        </div>
      </div>
    </div>
  );
}
