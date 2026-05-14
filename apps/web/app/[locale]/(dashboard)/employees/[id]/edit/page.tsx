import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EmployeeEditContent } from '@/components/dashboard/employees/EmployeeEditContent';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('employees');
  return { title: t('edit.title') };
}

export default async function EditEmployeePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EmployeeEditContent id={id} />;
}
