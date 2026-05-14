import { getTranslations } from 'next-intl/server';
import { AzureUsersPageClient } from './azure-users-page-client';

export default async function AzureUsersPage() {
  const t = await getTranslations('azure');

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-foreground">{t('usersTitle')}</h1>
      </header>
      <AzureUsersPageClient />
    </div>
  );
}
