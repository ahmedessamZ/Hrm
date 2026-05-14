'use client';

import { useTranslations } from 'next-intl';
import { EnumSelect } from '@/components/shared/EnumSelect';
import type { EmployeeStatus, EmployeeLevel } from '@hrm/types';

export interface EmployeeFilterState {
  department_id: string | undefined;
  status: EmployeeStatus | undefined;
  level: EmployeeLevel | undefined;
}

interface Department {
  id: string;
  name: string;
}

interface EmployeeFiltersProps {
  filters: EmployeeFilterState;
  onFilterChange: (filters: EmployeeFilterState) => void;
  departments: Department[];
  isLoading?: boolean;
}

export function EmployeeFilters({
  filters,
  onFilterChange,
  departments,
  isLoading = false,
}: EmployeeFiltersProps) {
  const t = useTranslations('employees');

  return (
    <div className="flex flex-wrap gap-2">
      <EnumSelect
        value={filters.department_id}
        onChange={(v) => onFilterChange({ ...filters, department_id: v })}
        options={departments.map((d) => ({ value: d.id, label: d.name }))}
        placeholder={t('filter_all_departments')}
        allLabel={t('filter_all_departments')}
        disabled={isLoading}
        className="w-48"
      />
      <EnumSelect
        value={filters.status}
        onChange={(v) => onFilterChange({ ...filters, status: v as EmployeeStatus | undefined })}
        options={(['active', 'inactive', 'probation', 'suspended', 'terminated'] as EmployeeStatus[]).map((s) => ({ value: s, label: t(`status.${s}`) }))}
        placeholder={t('filter_all_statuses')}
        allLabel={t('filter_all_statuses')}
        disabled={isLoading}
        className="w-40"
      />
      <EnumSelect
        value={filters.level}
        onChange={(v) => onFilterChange({ ...filters, level: v as EmployeeLevel | undefined })}
        options={(['internship', 'entry', 'junior', 'mid', 'senior', 'lead', 'manager'] as EmployeeLevel[]).map((l) => ({ value: l, label: t(`level.${l}`) }))}
        placeholder={t('filter_all_levels')}
        allLabel={t('filter_all_levels')}
        disabled={isLoading}
        className="w-36"
      />
    </div>
  );
}
