'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { EmployeeForm } from '@/components/dashboard/employees/EmployeeForm';
import { useCreateEmployee } from '@/lib/hooks/dashboard/useEmployees';
import { useUIStore } from '@/stores/ui';
import type { CreateEmployeeDto } from '@hrm/dto';

export default function NewEmployeePage() {
  const t = useTranslations('employees');
  const router = useRouter();
  const pushToast = useUIStore((s) => s.pushToast);
  const createMutation = useCreateEmployee();

  const handleSubmit = (data: CreateEmployeeDto) => {
    createMutation.mutate(data, {
      onSuccess: (employee) => {
        pushToast({ variant: 'success', title: t('create.success') });
        router.push(`/employees/${employee.id}`);
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('create.title')}</h1>
        <p className="text-muted-foreground">{t('create.subtitle')}</p>
      </div>
      <EmployeeForm
        mode="create"
        onSubmit={handleSubmit}
        isLoading={createMutation.isPending}
      />
    </div>
  );
}
