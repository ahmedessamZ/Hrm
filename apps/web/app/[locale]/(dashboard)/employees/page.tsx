import { getTranslations } from 'next-intl/server';
import { EmployeeTable } from '@/components/dashboard/employees/EmployeeTable';

export async function generateMetadata() {
  const t = await getTranslations('employees');
  return { title: t('title') };
}

export default async function EmployeesPage() {
  const t = await getTranslations('employees');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('subtitle')}</p>
      </div>
      <EmployeeTable />
    </div>
  );
}
