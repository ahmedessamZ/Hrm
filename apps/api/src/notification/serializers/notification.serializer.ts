import { Prisma } from '@prisma/client';
import type { NotificationResource } from '@hrm/types';

type NotificationWithSender = Prisma.NotificationGetPayload<{ include: { sentBy: true } }>;
export type NotificationWithStats = NotificationWithSender & {
  readCount?: number;
  unreadCount?: number;
};

export function serializeNotification(row: NotificationWithStats): NotificationResource {
  const resource: NotificationResource = {
    id: row.id,
    title: row.title,
    body: row.body,
    type: row.type as NotificationResource['type'],
    target_type: row.targetType as NotificationResource['target_type'],
    target_ids: row.targetIds,
    recipients_count: row.recipientsCount,
    sent_by: { id: row.sentBy.id, name: row.sentBy.name },
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };

  if (row.data) resource.data = row.data as Record<string, string>;
  if (row.readCount !== undefined) resource.read_count = row.readCount;
  if (row.unreadCount !== undefined) resource.unread_count = row.unreadCount;

  return resource;
}
