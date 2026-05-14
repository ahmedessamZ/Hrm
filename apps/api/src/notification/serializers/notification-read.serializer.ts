import { Prisma } from '@prisma/client';
import type { NotificationReadResource } from '@hrm/types';

export type NotificationReadWithNotification = Prisma.NotificationReadGetPayload<{
  include: {
    notification: { select: { id: true; title: true; body: true; type: true } };
  };
}>;

export function serializeNotificationRead(row: NotificationReadWithNotification): NotificationReadResource {
  return {
    id: row.id,
    notification: {
      id: row.notification.id,
      title: row.notification.title,
      body: row.notification.body,
      type: row.notification.type as NotificationReadResource['notification']['type'],
    },
    is_read: row.readAt !== null,
    read_at: row.readAt ? row.readAt.toISOString() : null,
    created_at: row.createdAt.toISOString(),
  };
}
