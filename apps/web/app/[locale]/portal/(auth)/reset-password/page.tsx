import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { LocaleSwitcher } from '@/components/shared/LocaleSwitcher';
import { ResetPasswordForm } from '@/components/portal/auth/ResetPasswordForm';

export async function generateMetadata() {
  const t = await getTranslations('portal.auth');
  return { title: t('resetTitle') };
}

interface PortalResetPasswordPageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function PortalResetPasswordPage({
  searchParams,
}: PortalResetPasswordPageProps) {
  const t = await getTranslations('portal.auth');
  const { token } = await searchParams;

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background px-4 py-8">
      <div className="absolute end-4 top-4">
        <LocaleSwitcher />
      </div>
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">{t('resetTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('resetSubtitle')}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          {token && token.length > 0 ? (
            <ResetPasswordForm token={token} />
          ) : (
            <div className="space-y-4 text-center">
              <p className="text-sm text-destructive">{t('invalidToken')}</p>
              <Link
                href="/portal/forgot-password"
                className="inline-block text-sm font-medium text-primary hover:underline"
              >
                {t('requestNewLink')}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
