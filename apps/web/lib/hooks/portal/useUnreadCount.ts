import { useQuery } from '@tanstack/react-query';
import { portalGetUnreadCount } from '@/lib/api/portal/notifications';

export function useUnreadCount() {
  return useQuery({
    queryKey: ['portal', 'unread-count'],
    queryFn: portalGetUnreadCount,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
