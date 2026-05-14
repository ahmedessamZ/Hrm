'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { PORTAL_NAV_ITEMS } from './portalNavItems';

interface PortalBottomNavProps {
  className?: string;
}

export function PortalBottomNav({ className }: PortalBottomNavProps) {
  const t = useTranslations('portal.nav');
  const pathname = usePathname();

  return (
    <nav
      aria-label={t('mainNavLabel')}
      className={cn(
        'fixed bottom-0 inset-x-0 z-30 border-t border-border bg-background',
        'pb-[env(safe-area-inset-bottom)]',
        className
      )}
    >
      <ul className="flex">
        {PORTAL_NAV_ITEMS.map(({ href, labelKey, icon: Icon }) => {
          const active =
            href === '/portal' ? pathname === '/portal' : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-xs transition-colors',
                  active
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon
                  className="h-5 w-5"
                  fill={active ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                <span>{t(labelKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
