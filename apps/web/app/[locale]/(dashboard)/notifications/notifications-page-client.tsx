'use client';

import { useCallback, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter, usePathname } from '@/i18n/navigation';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { NotificationToolbar } from '@/components/dashboard/notifications/NotificationToolbar';
import { NotificationList } from '@/components/dashboard/notifications/NotificationList';
import { BroadcastForm } from '@/components/dashboard/notifications/BroadcastForm';
import {
  notificationFilterToSearchParams,
  type NotificationFilterState,
} from '@/lib/types/notification-filters';
import { usePermission } from '@/lib/hooks/usePermission';
import { PERMISSIONS } from '@/lib/permissions';
import type {
  NotificationResource,
  PaginatedResponse,
} from '@hrm/types';

interface Props {
  initialList?: PaginatedResponse<NotificationResource>;
  initialFilters: NotificationFilterState;
}

export function NotificationsPageClient({
  initialList,
  initialFilters,
}: Props) {
  const t = useTranslations('notifications');
  const tBroadcast = useTranslations('notifications.broadcast');
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const { can } = usePermission();

  const [filters, setFilters] = useState<NotificationFilterState>(initialFilters);
  const [broadcastOpen, setBroadcastOpen] = useState(false);

  const handleFiltersChange = useCallback(
    (next: NotificationFilterState) => {
      setFilters(next);
      const qs = notificationFilterToSearchParams(next).toString();
      const target = qs ? `${pathname}?${qs}` : pathname;
      startTransition(() => {
        router.replace(target, { scroll: false });
      });
    },
    [pathname, router],
  );

  const canSend = can(PERMISSIONS.NOTIFICATIONS_SEND);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="text-muted-foreground text-sm">{t('subtitle')}</p>
        </div>
        {canSend && !broadcastOpen && (
          <Button onClick={() => setBroadcastOpen(true)}>
            <Plus className="me-2 h-4 w-4" aria-hidden="true" />
            {tBroadcast('expand')}
          </Button>
        )}
      </header>

      {canSend && broadcastOpen && (
        <Card>
          <CardContent className="p-4 md:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{tBroadcast('title')}</h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setBroadcastOpen(false)}
                aria-label={tBroadcast('collapse')}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <BroadcastForm onSent={() => setBroadcastOpen(false)} />
          </CardContent>
        </Card>
      )}

      <NotificationToolbar
        filters={filters}
        onFiltersChange={handleFiltersChange}
      />

      <NotificationList
        filters={filters}
        onFiltersChange={handleFiltersChange}
        initialList={initialList}
      />
    </div>
  );
}
