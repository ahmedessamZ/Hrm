import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { QueryEmployeeNotificationDto } from '@hrm/dto';
import { NotificationType, Prisma } from '@prisma/client';

const NOTIFICATION_READ_INCLUDE = {
  notification: {
    select: { id: true, title: true, body: true, type: true },
  },
} as const;

@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(employeeId: string, query: QueryEmployeeNotificationDto) {
    const { is_read, type, page, limit } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.NotificationReadWhereInput = { employeeId };

    if (is_read === true) {
      where.readAt = { not: null };
    } else if (is_read === false) {
      where.readAt = null;
    }

    if (type) {
      where.notification = { type: type as NotificationType };
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.notificationRead.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: NOTIFICATION_READ_INCLUDE,
      }),
      this.prisma.notificationRead.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async markRead(employeeId: string, notificationReadId: string) {
    const record = await this.prisma.notificationRead.findUnique({
      where: { id: notificationReadId },
    });

    if (!record || record.employeeId !== employeeId) {
      throw new NotFoundException({ messageKey: 'notification.not_found' });
    }

    if (record.readAt) {
      return this.prisma.notificationRead.findUnique({
        where: { id: notificationReadId },
        include: NOTIFICATION_READ_INCLUDE,
      });
    }

    return this.prisma.notificationRead.update({
      where: { id: notificationReadId },
      data: { readAt: new Date() },
      include: NOTIFICATION_READ_INCLUDE,
    });
  }

  async markAllRead(employeeId: string) {
    return this.prisma.notificationRead.updateMany({
      where: { employeeId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  async unreadCount(employeeId: string): Promise<number> {
    return this.prisma.notificationRead.count({
      where: { employeeId, readAt: null },
    });
  }
}
