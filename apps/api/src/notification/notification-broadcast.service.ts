import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { NotificationType, NotificationTargetType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { CreateBroadcastDto } from '@hrm/dto';
import { QueryNotificationDto } from '@hrm/dto';
import { FcmService } from './fcm.service';

interface FanOutPayload {
  notificationId: string;
  employeeIds: string[];
  sendPush: boolean;
  title: string;
  body: string;
  data?: Record<string, string>;
}

@Injectable()
export class NotificationBroadcastService {
  private readonly logger = new Logger(NotificationBroadcastService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
    private readonly fcmService: FcmService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async validateTargetIds(targetType: NotificationTargetType, targetIds: string[]): Promise<void> {
    if (targetType === 'all') return;

    let count: number;
    if (targetType === 'department') {
      count = await this.prisma.department.count({ where: { id: { in: targetIds } } });
    } else if (targetType === 'position') {
      count = await this.prisma.position.count({ where: { id: { in: targetIds } } });
    } else {
      count = await this.prisma.employee.count({
        where: { id: { in: targetIds }, deletedAt: null },
      });
    }

    if (count !== targetIds.length) {
      throw new BadRequestException('One or more target IDs not found');
    }
  }

  async resolveEmployees(targetType: NotificationTargetType, targetIds: string[]): Promise<string[]> {
    const where: Prisma.EmployeeWhereInput = { deletedAt: null, status: 'active' };

    if (targetType === 'department') {
      where.departmentId = { in: targetIds };
    } else if (targetType === 'position') {
      where.positionId = { in: targetIds };
    } else if (targetType === 'individual') {
      where.id = { in: targetIds };
    }

    const employees = await this.prisma.employee.findMany({
      where,
      select: { id: true },
    });

    return employees.map((e) => e.id);
  }

  async create(dto: CreateBroadcastDto, adminId: string) {
    if (dto.target_type !== 'all' && dto.target_ids?.length) {
      await this.validateTargetIds(dto.target_type as NotificationTargetType, dto.target_ids);
    }

    const employeeIds = await this.resolveEmployees(
      dto.target_type as NotificationTargetType,
      dto.target_ids ?? [],
    );

    if (employeeIds.length === 0) {
      throw new BadRequestException({ messageKey: 'notification.no_target_employees' });
    }

    const notification = await this.prisma.notification.create({
      data: {
        id: this.idGen.generate(),
        title: dto.title,
        body: dto.body,
        type: dto.type as NotificationType,
        targetType: dto.target_type as NotificationTargetType,
        targetIds: dto.target_ids ?? [],
        data: dto.data ?? Prisma.JsonNull,
        sentById: adminId,
      },
      include: { sentBy: true },
    });

    const payload: FanOutPayload = {
      notificationId: notification.id,
      employeeIds,
      sendPush: dto.send_push ?? true,
      title: dto.title,
      body: dto.body,
      data: dto.data,
    };

    this.eventEmitter.emit('notification.broadcast', payload);

    return notification;
  }

  @OnEvent('notification.broadcast')
  async handleFanOut(payload: FanOutPayload): Promise<void> {
    const { notificationId, employeeIds, sendPush, title, body, data } = payload;

    try {
      await this.prisma.$transaction([
        this.prisma.notificationRead.createMany({
          data: employeeIds.map((employeeId) => ({
            id: this.idGen.generate(),
            notificationId,
            employeeId,
          })),
          skipDuplicates: true,
        }),
        this.prisma.notification.update({
          where: { id: notificationId },
          data: { recipientsCount: employeeIds.length },
        }),
      ]);
    } catch (err) {
      this.logger.error(
        `Fan-out FAILED for notification ${notificationId} — notification exists in DB but has 0 NotificationRead rows. Manual reprocessing required.`,
        err,
      );
      return;
    }

    if (sendPush) {
      await this.fcmService.sendMulticast(employeeIds, { title, body, data });
    }
  }

  async findAll(query: QueryNotificationDto) {
    const { search, type, target_type, sort_by, sort_order, page, limit } = query;
    const skip = (page - 1) * limit;

    const sortFieldMap: Record<string, string> = {
      created_at: 'createdAt',
      recipients_count: 'recipientsCount',
    };

    const where: Prisma.NotificationWhereInput = {};
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { body: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (type) where.type = type as NotificationType;
    if (target_type) where.targetType = target_type as NotificationTargetType;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortFieldMap[sort_by]]: sort_order },
        include: { sentBy: true },
      }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id },
      include: { sentBy: true },
    });

    if (!notification) throw new NotFoundException({ messageKey: 'notification.not_found' });

    const [readCount, unreadCount] = await this.prisma.$transaction([
      this.prisma.notificationRead.count({ where: { notificationId: id, readAt: { not: null } } }),
      this.prisma.notificationRead.count({ where: { notificationId: id, readAt: null } }),
    ]);

    return { ...notification, readCount, unreadCount };
  }
}
