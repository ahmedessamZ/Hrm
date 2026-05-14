import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { AttendanceTypeSerializer } from './serializers/attendance-type.serializer';
import type { AttendanceTypeResource, AttendanceTypeUsageResource } from '@hrm/types';
import type { CreateAttendanceTypeDto, UpdateAttendanceTypeDto } from '@hrm/dto';
import type { Prisma } from '@prisma/client';
import type { LeavePageResult } from './types';

interface ListQuery {
  page?: number;
  per_page?: number;
  is_active?: boolean;
}

@Injectable()
export class AttendanceTypeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serializer: AttendanceTypeSerializer,
    private readonly idGen: IdGeneratorService,
  ) {}

  async list(query: ListQuery): Promise<LeavePageResult<AttendanceTypeResource>> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 15;
    const where: Prisma.AttendanceTypeWhereInput =
      query.is_active !== undefined ? { isActive: query.is_active } : {};

    const [items, total] = await Promise.all([
      this.prisma.attendanceType.findMany({
        where,
        skip: (page - 1) * perPage,
        take: perPage,
        orderBy: { name: 'asc' },
      }),
      this.prisma.attendanceType.count({ where }),
    ]);

    return {
      data: this.serializer.serializeMany(items),
      meta: { page, limit: perPage, total, totalPages: Math.ceil(total / perPage) },
    };
  }

  async listActiveWithUsage(employeeId: string): Promise<AttendanceTypeUsageResource[]> {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const [types, usages] = await Promise.all([
      this.prisma.attendanceType.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.request.groupBy({
        by: ['attendanceTypeId'],
        where: {
          employeeId,
          type: 'attendance',
          attendanceTypeId: { not: null },
          status: { in: ['pending', 'approved', 'escalated'] },
          requestDate: { gte: monthStart, lt: monthEnd },
        },
        _count: { _all: true },
        _sum: { hours: true },
      }),
    ]);

    const usageMap = new Map(
      usages.map((u) => [
        u.attendanceTypeId as string,
        { requests: u._count._all, hours: Number(u._sum.hours ?? 0) },
      ]),
    );

    return types.map((at) => {
      const usage = usageMap.get(at.id) ?? { requests: 0, hours: 0 };
      return {
        ...this.serializer.serialize(at),
        monthly_requests_used: usage.requests,
        monthly_hours_used: usage.hours,
      };
    });
  }

  async findById(id: string): Promise<AttendanceTypeResource> {
    const at = await this.prisma.attendanceType.findUnique({ where: { id } });
    if (!at) throw new NotFoundException({ messageKey: 'leave.attendance_type_not_found' });
    return this.serializer.serialize(at);
  }

  async create(dto: CreateAttendanceTypeDto): Promise<AttendanceTypeResource> {
    const existing = await this.prisma.attendanceType.findUnique({
      where: { name: dto.name },
    });
    if (existing) throw new ConflictException({ messageKey: 'leave.attendance_type_name_exists' });

    if (
      dto.has_limit &&
      dto.max_hours_per_month == null &&
      dto.max_requests_per_month == null &&
      dto.max_hours_per_request == null
    ) {
      throw new UnprocessableEntityException(
        'At least one limit field must be set when has_limit is true',
      );
    }

    const at = await this.prisma.attendanceType.create({
      data: {
        id: this.idGen.generate(),
        name: dto.name,
        description: dto.description ?? null,
        hasLimit: dto.has_limit ?? false,
        maxHoursPerMonth: dto.max_hours_per_month ?? null,
        maxRequestsPerMonth: dto.max_requests_per_month ?? null,
        maxHoursPerRequest: dto.max_hours_per_request ?? null,
        requiresApproval: dto.requires_approval ?? false,
        isActive: dto.is_active ?? true,
      },
    });

    return this.serializer.serialize(at);
  }

  async update(id: string, dto: UpdateAttendanceTypeDto): Promise<AttendanceTypeResource> {
    const existing = await this.prisma.attendanceType.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ messageKey: 'leave.attendance_type_not_found' });

    if (dto.name && dto.name !== existing.name) {
      const nameConflict = await this.prisma.attendanceType.findUnique({
        where: { name: dto.name },
      });
      if (nameConflict) throw new ConflictException({ messageKey: 'leave.attendance_type_name_exists' });
    }

    const at = await this.prisma.attendanceType.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.has_limit !== undefined && { hasLimit: dto.has_limit }),
        ...(dto.max_hours_per_month !== undefined && { maxHoursPerMonth: dto.max_hours_per_month }),
        ...(dto.max_requests_per_month !== undefined && {
          maxRequestsPerMonth: dto.max_requests_per_month,
        }),
        ...(dto.max_hours_per_request !== undefined && {
          maxHoursPerRequest: dto.max_hours_per_request,
        }),
        ...(dto.requires_approval !== undefined && { requiresApproval: dto.requires_approval }),
        ...(dto.is_active !== undefined && { isActive: dto.is_active }),
      },
    });

    return this.serializer.serialize(at);
  }

  async delete(id: string): Promise<void> {
    const existing = await this.prisma.attendanceType.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ messageKey: 'leave.attendance_type_not_found' });

    const pending = await this.prisma.request.count({
      where: {
        attendanceTypeId: id,
        status: { in: ['pending', 'escalated'] },
      },
    });
    if (pending > 0) {
      throw new ConflictException(
        'Cannot delete attendance type with pending or escalated requests',
      );
    }

    await this.prisma.attendanceType.delete({ where: { id } });
  }
}
