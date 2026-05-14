import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EmployeeDetailContent } from '@/components/dashboard/employees/EmployeeDetailContent';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('employees');
  return { title: t('detail.tabs.profile') };
}

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EmployeeDetailContent id={id} />;
}
