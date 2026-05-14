'use client';

import { useTranslations } from 'next-intl';
import { Bell } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { LocaleSwitcher } from '@/components/shared/LocaleSwitcher';
import { usePortalAuthStore } from '@/stores/portalAuth';
import { useUnreadCount } from '@/lib/hooks/portal/useUnreadCount';
import { EmployeeAvatar } from './EmployeeAvatar';

export function PortalTopNav() {
  const tNav = useTranslations('portal.nav');
  const tTop = useTranslations('portal.topNav');
  const employee = usePortalAuthStore((s) => s.employee);
  const { data } = useUnreadCount();
  const unread = data?.data?.unread_count ?? 0;
  const badge = unread > 99 ? '99+' : unread;

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background px-4">
      <div className="font-semibold">{tNav('brand')}</div>
      <div className="flex items-center gap-2">
        <LocaleSwitcher />
        <Link
          href="/portal/notifications"
          aria-label={tTop('notifications', { count: unread })}
          className="relative inline-flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
          {unread > 0 ? (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 end-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground"
            >
              {badge}
            </span>
          ) : null}
        </Link>
        {employee ? (
          <Link
            href="/portal/profile"
            aria-label={tNav('profile')}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full"
          >
            <EmployeeAvatar
              employee={{ name: employee.name, avatarUrl: employee.avatarUrl ?? null }}
              size={32}
            />
          </Link>
        ) : null}
      </div>
    </header>
  );
}
