import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { VacationTypeSerializer } from './serializers/vacation-type.serializer';
import type { VacationTypeResource } from '@hrm/types';
import type { CreateVacationTypeDto, UpdateVacationTypeDto } from '@hrm/dto';
import type { Prisma } from '@prisma/client';
import type { LeavePageResult } from './types';

interface ListQuery {
  page?: number;
  per_page?: number;
  is_active?: boolean;
}

@Injectable()
export class VacationTypeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serializer: VacationTypeSerializer,
    private readonly idGen: IdGeneratorService,
  ) {}

  async list(query: ListQuery): Promise<LeavePageResult<VacationTypeResource>> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 15;
    const where: Prisma.VacationTypeWhereInput =
      query.is_active !== undefined ? { isActive: query.is_active } : {};

    const [items, total] = await Promise.all([
      this.prisma.vacationType.findMany({
        where,
        skip: (page - 1) * perPage,
        take: perPage,
        orderBy: { name: 'asc' },
      }),
      this.prisma.vacationType.count({ where }),
    ]);

    return {
      data: this.serializer.serializeMany(items),
      meta: { page, limit: perPage, total, totalPages: Math.ceil(total / perPage) },
    };
  }

  async listActiveForEmployee(): Promise<VacationTypeResource[]> {
    const types = await this.prisma.vacationType.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
    return this.serializer.serializeMany(types);
  }

  async findById(id: string): Promise<VacationTypeResource> {
    const vt = await this.prisma.vacationType.findUnique({ where: { id } });
    if (!vt) throw new NotFoundException({ messageKey: 'leave.vacation_type_not_found' });
    return this.serializer.serialize(vt);
  }

  async create(dto: CreateVacationTypeDto): Promise<VacationTypeResource> {
    const existing = await this.prisma.vacationType.findUnique({
      where: { name: dto.name },
    });
    if (existing) throw new ConflictException({ messageKey: 'leave.vacation_type_name_exists' });

    const vt = await this.prisma.vacationType.create({
      data: {
        id: this.idGen.generate(),
        name: dto.name,
        balance: dto.balance,
        maxDaysPerMonth: dto.max_days_per_month ?? null,
        maxDaysPerWeek: dto.max_days_per_week ?? null,
        unlockAfterMonths: dto.unlock_after_months ?? 0,
        noticeDays: dto.notice_days ?? 0,
        isPaid: dto.is_paid ?? true,
        requiresManagerApproval: dto.requires_manager_approval ?? false,
        requiresHrApproval: dto.requires_hr_approval ?? true,
        isActive: dto.is_active ?? true,
      },
    });

    return this.serializer.serialize(vt);
  }

  async update(id: string, dto: UpdateVacationTypeDto): Promise<VacationTypeResource> {
    const existing = await this.prisma.vacationType.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ messageKey: 'leave.vacation_type_not_found' });

    if (dto.name && dto.name !== existing.name) {
      const nameConflict = await this.prisma.vacationType.findUnique({
        where: { name: dto.name },
      });
      if (nameConflict) throw new ConflictException({ messageKey: 'leave.vacation_type_name_exists' });
    }

    const vt = await this.prisma.vacationType.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.balance !== undefined && { balance: dto.balance }),
        ...(dto.max_days_per_month !== undefined && { maxDaysPerMonth: dto.max_days_per_month }),
        ...(dto.max_days_per_week !== undefined && { maxDaysPerWeek: dto.max_days_per_week }),
        ...(dto.unlock_after_months !== undefined && { unlockAfterMonths: dto.unlock_after_months }),
        ...(dto.notice_days !== undefined && { noticeDays: dto.notice_days }),
        ...(dto.is_paid !== undefined && { isPaid: dto.is_paid }),
        ...(dto.requires_manager_approval !== undefined && {
          requiresManagerApproval: dto.requires_manager_approval,
        }),
        ...(dto.requires_hr_approval !== undefined && {
          requiresHrApproval: dto.requires_hr_approval,
        }),
        ...(dto.is_active !== undefined && { isActive: dto.is_active }),
      },
    });

    return this.serializer.serialize(vt);
  }

  async delete(id: string): Promise<void> {
    const existing = await this.prisma.vacationType.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ messageKey: 'leave.vacation_type_not_found' });

    const pending = await this.prisma.request.count({
      where: {
        vacationTypeId: id,
        status: { in: ['pending', 'escalated'] },
      },
    });
    if (pending > 0) {
      throw new ConflictException(
        'Cannot delete vacation type with pending or escalated requests',
      );
    }

    await this.prisma.vacationType.delete({ where: { id } });
  }
}
