'use client';

import { useTranslations } from 'next-intl';
import { EmployeeCard, EmployeeCardSkeleton } from './EmployeeCard';
import { EmployeeDetailTabs } from './EmployeeDetailTabs';
import { useEmployee } from '@/lib/hooks/dashboard/useEmployees';

export function EmployeeDetailContent({ id }: { id: string }) {
  const t = useTranslations('employees');
  const { data: employee, isLoading, isError } = useEmployee(id);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <EmployeeCardSkeleton />
      </div>
    );
  }

  if (isError || !employee) {
    return (
      <div className="flex items-center justify-center py-16">
        <p className="text-muted-foreground">{t('not_found')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <EmployeeCard employee={employee} />
      <EmployeeDetailTabs employee={employee} />
    </div>
  );
}
