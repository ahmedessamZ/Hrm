import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { serverApiFetch } from '@/lib/api/server-fetch';
import { ApiError } from '@/lib/api/client';
import type { ApiResponse, SettingsResource } from '@hrm/types';
import { SettingsPageClient } from './SettingsPageClient';

export default async function SettingsPage() {
  const locale = await getLocale();

  try {
    const response = await serverApiFetch<ApiResponse<SettingsResource>>(
      '/admin/settings',
      {},
      locale
    );

    if (!response.data) {
      const t = await getTranslations('settings');
      return <AccessDenied message={t('accessDenied')} />;
    }

    return <SettingsPageClient initialSettings={response.data} />;
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        redirect(`/${locale}/login`);
      }
      if (err.status === 403) {
        const t = await getTranslations('settings');
        return <AccessDenied message={t('accessDenied')} />;
      }
    }
    throw err;
  }
}

function AccessDenied({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="rounded-lg border border-border bg-card p-6 text-center">
        <p className="text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}
