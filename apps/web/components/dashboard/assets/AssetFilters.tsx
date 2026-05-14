'use client';

import { useTranslations } from 'next-intl';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { AssetStatus, AssetCondition } from '@hrm/types';

export interface AssetFilterState {
  category: string | undefined;
  status: AssetStatus | undefined;
  condition: AssetCondition | undefined;
}

interface Props {
  filters: AssetFilterState;
  onFilterChange: (filters: AssetFilterState) => void;
  /** Categories observed on the current page — sparse early in deployment lifetime. */
  knownCategories?: string[];
  isLoading?: boolean;
}

const ALL = '__all__';

const STATUSES: AssetStatus[] = ['available', 'assigned', 'under_repair', 'retired'];
const CONDITIONS: AssetCondition[] = ['excellent', 'good', 'fair', 'poor'];

function toUndefinedIfAll(v: string | null | undefined): string | undefined {
  if (!v || v === ALL) return undefined;
  return v;
}

export function AssetFilters({
  filters,
  onFilterChange,
  knownCategories = [],
  isLoading = false,
}: Props) {
  const t = useTranslations('assets');

  return (
    <div className="flex flex-wrap gap-2">
      <Input
        type="text"
        list="asset-category-suggestions"
        placeholder={t('filters.category')}
        value={filters.category ?? ''}
        onChange={(e) =>
          onFilterChange({ ...filters, category: e.target.value || undefined })
        }
        disabled={isLoading}
        className="w-44"
      />
      <datalist id="asset-category-suggestions">
        {knownCategories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <Select
        value={filters.status ?? ALL}
        onValueChange={(v) =>
          onFilterChange({
            ...filters,
            status: toUndefinedIfAll(v) as AssetStatus | undefined,
          })
        }
        disabled={isLoading}
      >
        <SelectTrigger className="w-40">
          <SelectValue placeholder={t('filters.allStatuses')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t('filters.allStatuses')}</SelectItem>
          {STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {t(`status.${s}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={filters.condition ?? ALL}
        onValueChange={(v) =>
          onFilterChange({
            ...filters,
            condition: toUndefinedIfAll(v) as AssetCondition | undefined,
          })
        }
        disabled={isLoading}
      >
        <SelectTrigger className="w-40">
          <SelectValue placeholder={t('filters.allConditions')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t('filters.allConditions')}</SelectItem>
          {CONDITIONS.map((c) => (
            <SelectItem key={c} value={c}>
              {t(`condition.${c}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
