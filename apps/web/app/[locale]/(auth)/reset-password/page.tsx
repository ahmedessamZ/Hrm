import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { AdminResetPasswordForm } from '@/components/dashboard/auth/AdminResetPasswordForm';

export async function generateMetadata() {
  const t = await getTranslations('auth');
  return { title: t('resetTitle') };
}

interface AdminResetPasswordPageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function AdminResetPasswordPage({
  searchParams,
}: AdminResetPasswordPageProps) {
  const t = await getTranslations('auth');
  const { token } = await searchParams;

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-1 text-center">
        <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-primary font-bold text-primary-foreground">
          H
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('resetTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('resetSubtitle')}</p>
      </div>
      <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
        {token && token.length > 0 ? (
          <AdminResetPasswordForm token={token} />
        ) : (
          <div className="space-y-4 text-center">
            <p className="text-sm text-destructive">{t('invalidToken')}</p>
            <Link
              href="/forgot-password"
              className="inline-block text-sm font-medium text-primary hover:underline"
            >
              {t('requestNewLink')}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
