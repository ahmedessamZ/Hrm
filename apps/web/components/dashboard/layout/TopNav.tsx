'use client';

import { useTranslations } from 'next-intl';
import { Menu, Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BreadcrumbNav } from './BreadcrumbNav';
import { LocaleSwitcher } from '@/components/shared/LocaleSwitcher';
import { UserMenu } from './UserMenu';
import { useSidebar } from './SidebarContext';
import type { AdminProfile } from '@hrm/types';

interface TopNavProps {
  user: AdminProfile;
}

export function TopNav({ user }: TopNavProps) {
  const t = useTranslations('topNav');
  const tNav = useTranslations('nav');
  const { toggleMobile } = useSidebar();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card px-4">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={toggleMobile}
        aria-label={tNav('openMenu')}
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </Button>

      <div className="flex-1 min-w-0">
        <BreadcrumbNav />
      </div>

      <div className="flex items-center gap-1">
        <LocaleSwitcher />
        <Button variant="ghost" size="icon" aria-label={t('notifications')}>
          <Bell className="h-5 w-5" aria-hidden="true" />
        </Button>
        <UserMenu user={user} />
      </div>
    </header>
  );
}
