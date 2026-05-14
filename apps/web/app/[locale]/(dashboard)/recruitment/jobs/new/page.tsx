import { getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';
import { JobForm } from '@/components/dashboard/recruitment/JobForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('recruitment');
  return { title: t('form.create_title') };
}

export default function NewJobPage() {
  return <JobForm mode="create" />;
}
