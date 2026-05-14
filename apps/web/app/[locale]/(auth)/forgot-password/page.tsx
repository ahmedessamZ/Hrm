import { getTranslations } from 'next-intl/server';
import { AdminForgotPasswordForm } from '@/components/dashboard/auth/AdminForgotPasswordForm';

export async function generateMetadata() {
  const t = await getTranslations('auth');
  return { title: t('forgotTitle') };
}

export default async function AdminForgotPasswordPage() {
  const t = await getTranslations('auth');

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-1 text-center">
        <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-primary font-bold text-primary-foreground">
          H
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('forgotTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('forgotSubtitle')}</p>
      </div>
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
        <AdminForgotPasswordForm />
      </div>
    </div>
  );
}
