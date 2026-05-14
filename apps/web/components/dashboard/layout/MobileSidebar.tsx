'use client';

import { useLocale, useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useSidebar } from './SidebarContext';
import { SidebarLink } from './SidebarLink';
import { NAV_LINKS } from './nav-links';

export function MobileSidebar() {
  const { mobileOpen, setMobileOpen } = useSidebar();
  const t = useTranslations('nav');
  const locale = useLocale();
  const pathname = usePathname();

  return (
    <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
      <SheetContent side={locale === 'ar' ? 'right' : 'left'} className="w-64 p-0">
        <SheetHeader className="h-16 flex justify-center border-b px-4">
          <SheetTitle className="text-start">{t('menu')}</SheetTitle>
        </SheetHeader>
        <nav className="py-4 px-2 space-y-1">
          {NAV_LINKS.map(({ key, href, icon }) => {
            const isActive =
              href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
            return (
              <SidebarLink
                key={key}
                href={href}
                icon={icon}
                label={t(key)}
                isCollapsed={false}
                isActive={isActive}
                onClick={() => setMobileOpen(false)}
              />
            );
          })}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
