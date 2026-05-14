import { getTranslations } from 'next-intl/server';
import { AlertCircle } from 'lucide-react';
import { LocaleSwitcher } from '@/components/shared/LocaleSwitcher';
import { PortalLoginForm } from '@/components/portal/auth/PortalLoginForm';
import { MicrosoftSsoButton } from '@/components/shared/MicrosoftSsoButton';

interface Props {
  searchParams: Promise<{ error?: string }>;
}

export async function generateMetadata() {
  const t = await getTranslations('portal.auth');
  return { title: t('loginTitle') };
}

export default async function PortalLoginPage({ searchParams }: Props) {
  const t = await getTranslations('portal.auth');
  const tAzure = await getTranslations('azure');
  const { error } = await searchParams;
  const azureError = error?.startsWith('azure.') ? error.slice('azure.'.length) : null;

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-8">
      <div className="absolute end-4 top-4">
        <LocaleSwitcher />
      </div>
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-1 text-center">
          {/* TODO(M27): replace placeholder mark with the company logo from Settings once M27 ships. */}
          <div
            aria-hidden="true"
            className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-primary font-bold text-primary-foreground"
          >
            H
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('loginTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('loginSubtitle')}</p>
        </div>

        {azureError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tAzure(azureError as Parameters<typeof tAzure>[0])}</span>
          </div>
        )}

        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <PortalLoginForm />
        </div>

        <div className="relative flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-border" />
          <span>{t('orContinueWith')}</span>
          <div className="h-px flex-1 bg-border" />
        </div>

        <MicrosoftSsoButton label={tAzure('signInWithMicrosoft')} />
      </div>
    </div>
  );
}
