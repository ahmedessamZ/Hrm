'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { usePortalAuthStore } from '@/stores/portalAuth';
import { cn } from '@/lib/utils';
import { EmployeeAvatar } from './EmployeeAvatar';
import { LogoutButton } from '@/components/portal/auth/LogoutButton';
import { PORTAL_NAV_ITEMS, PORTAL_JIRA_NAV_ITEM } from './portalNavItems';

interface PortalSidebarProps {
  className?: string;
  jiraEnabled?: boolean;
}

export function PortalSidebar({ className, jiraEnabled }: PortalSidebarProps) {
  const t = useTranslations('portal.nav');
  const pathname = usePathname();
  const employee = usePortalAuthStore((s) => s.employee);
  const navItems = jiraEnabled ? [...PORTAL_NAV_ITEMS, PORTAL_JIRA_NAV_ITEM] : PORTAL_NAV_ITEMS;

  return (
    <aside
      className={cn(
        'flex w-60 shrink-0 flex-col border-e border-border bg-background',
        className
      )}
    >
      <div className="px-4 py-5 text-lg font-semibold">{t('brand')}</div>
      <nav aria-label={t('mainNavLabel')} className="flex-1 px-2">
        <ul className="space-y-1">
          {navItems.map(({ href, labelKey, icon: Icon }) => {
            const active =
              href === '/portal' ? pathname === '/portal' : pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors min-h-11',
                    active
                      ? 'bg-accent text-foreground font-medium'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                  )}
                >
                  <Icon
                    className="h-4 w-4"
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
      {employee ? (
        <div className="border-t border-border p-3">
          <div className="flex items-center gap-3">
            <EmployeeAvatar
              employee={{ name: employee.name, avatarUrl: employee.avatarUrl ?? null }}
              size={40}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{employee.name}</div>
              <div className="truncate text-xs text-muted-foreground">{employee.email}</div>
              {employee.position ? (
                <div className="truncate text-xs text-muted-foreground">
                  {employee.position.name}
                </div>
              ) : null}
            </div>
          </div>
          <div data-slot="logout" className="mt-3">
            <LogoutButton variant="compact" />
          </div>
        </div>
      ) : null}
    </aside>
  );
}
