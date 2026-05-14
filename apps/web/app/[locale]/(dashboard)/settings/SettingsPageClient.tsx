'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSettings } from '@/lib/hooks/dashboard/useSettings';
import { SettingsForm } from '@/components/dashboard/settings/SettingsForm';
import { AzureSettingsForm } from '@/components/dashboard/azure/AzureSettingsForm';
import type { SettingsResource } from '@hrm/types';

interface Props {
  initialSettings: SettingsResource;
}

export function SettingsPageClient({ initialSettings }: Props) {
  const t = useTranslations('settings');
  const tAzure = useTranslations('azure');
  const { data } = useSettings({ initialData: initialSettings });
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Most modern browsers ignore the message but show their own prompt.
      e.returnValue = t('unsavedChanges');
      return t('unsavedChanges');
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty, t]);

  const settings = data ?? initialSettings;

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-foreground">{t('title')}</h1>
        <p className="text-muted-foreground text-sm">{t('subtitle')}</p>
      </header>
      <SettingsForm settings={settings} onDirtyChange={setIsDirty} />

      {/* Integrations */}
      <div className="rounded-xl border border-border bg-card">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between px-6 py-4 font-medium text-foreground">
            <span>{tAzure('settingsTitle')}</span>
            <svg
              aria-hidden="true"
              className="h-5 w-5 text-muted-foreground transition-transform group-open:rotate-180"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </summary>
          <div className="border-t border-border px-6 py-5">
            <AzureSettingsForm />
          </div>
        </details>
      </div>
    </div>
  );
}
