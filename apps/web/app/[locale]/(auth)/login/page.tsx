import { getTranslations } from 'next-intl/server';
import { AlertCircle } from 'lucide-react';
import { LoginForm } from '@/components/dashboard/auth/LoginForm';
import { MicrosoftSsoButton } from '@/components/shared/MicrosoftSsoButton';

interface Props {
  searchParams: Promise<{ error?: string }>;
}

export default async function LoginPage({ searchParams }: Props) {
  const t = await getTranslations('auth');
  const tAzure = await getTranslations('azure');
  const { error } = await searchParams;
  const azureError = error?.startsWith('azure.') ? error.slice('azure.'.length) : null;

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-1 text-center">
        <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-primary font-bold text-primary-foreground">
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
        <LoginForm />
      </div>

      <div className="relative flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" />
        <span>{t('orContinueWith')}</span>
        <div className="h-px flex-1 bg-border" />
      </div>

      <MicrosoftSsoButton label={tAzure('signInWithMicrosoft')} />
    </div>
  );
}
