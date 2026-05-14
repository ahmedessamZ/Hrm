import { getTranslations } from 'next-intl/server';
import { JiraTaskTable } from '@/components/portal/jira/JiraTaskTable';

export async function generateMetadata() {
  const t = await getTranslations('portalJira');
  return { title: t('title') };
}

export default function PortalJiraPage() {
  return <JiraTaskTable />;
}
