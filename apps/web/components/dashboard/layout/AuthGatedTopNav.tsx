import { getLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentAdmin } from '@/lib/api/auth-me';
import { AuthHydration } from './AuthHydration';
import { TopNav } from './TopNav';

export async function AuthGatedTopNav() {
  const locale = await getLocale();
  const user = await getCurrentAdmin(locale);
  if (!user) redirect(`/${locale}/login`);
  return (
    <>
      <AuthHydration user={user} />
      <TopNav user={user} />
    </>
  );
}

export function TopNavSkeleton() {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card px-4">
      <div className="h-9 w-9 rounded-md bg-muted/40 animate-pulse lg:hidden" />
      <div className="h-5 w-40 rounded bg-muted/40 animate-pulse" />
      <div className="ms-auto flex items-center gap-2">
        <div className="h-9 w-9 rounded-full bg-muted/40 animate-pulse" />
        <div className="h-9 w-9 rounded-full bg-muted/40 animate-pulse" />
        <div className="h-9 w-9 rounded-full bg-muted/40 animate-pulse" />
      </div>
    </header>
  );
}
