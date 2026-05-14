import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/components/shared/LocaleSwitcher';
import { ForgotPasswordForm } from '@/components/portal/auth/ForgotPasswordForm';

export async function generateMetadata() {
  const t = await getTranslations('portal.auth');
  return { title: t('forgotTitle') };
}

export default async function PortalForgotPasswordPage() {
  const t = await getTranslations('portal.auth');

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-8">
      <div className="absolute end-4 top-4">
        <LocaleSwitcher />
      </div>
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">{t('forgotTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('forgotSubtitle')}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <ForgotPasswordForm />
        </div>
      </div>
    </div>
  );
}
