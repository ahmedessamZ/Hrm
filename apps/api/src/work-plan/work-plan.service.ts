import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { TimeService } from '../common/time/time.service';
import type { PaginationMeta, WorkPlanResource } from '@hrm/types';
import {
  toWorkPlanResource,
  type WorkPlanWithCount,
} from './serializers/work-plan.serializer';
import type {
  CreateWorkPlanDto,
  UpdateWorkPlanDto,
  WorkPlanQueryDto,
  AssignWorkPlanDto,
} from '@hrm/dto';

@Injectable()
export class WorkPlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: TimeService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async list(query: WorkPlanQueryDto): Promise<{ data: WorkPlanResource[]; meta: PaginationMeta }> {
    const where: Prisma.WorkPlanWhereInput = {};
    if (query.search) {
      where.name = { contains: query.search, mode: 'insensitive' };
    }
    if (query.is_active !== undefined && query.is_active !== 'all') {
      where.isActive = query.is_active as boolean;
    }

    const today = this.time.today().toDate();
    const countWhere: Prisma.EmployeeWorkPlanWhereInput = {
      effectiveFrom: { lte: today },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }],
    };

    const sortField = query.sort_by === 'name' ? 'name' : 'createdAt';

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.workPlan.count({ where }),
      this.prisma.workPlan.findMany({
        where,
        orderBy: { [sortField]: query.sort_order },
        skip: (query.page - 1) * query.per_page,
        take: query.per_page,
        include: { _count: { select: { employeeWorkPlans: { where: countWhere } } } },
      }),
    ]);

    return {
      data: rows.map((r) => toWorkPlanResource(r as WorkPlanWithCount)),
      meta: {
        page: query.page,
        limit: query.per_page,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.per_page)),
      },
    };
  }

  async get(id: string): Promise<WorkPlanResource> {
    const today = this.time.today().toDate();
    const row = await this.prisma.workPlan.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            employeeWorkPlans: {
              where: {
                effectiveFrom: { lte: today },
                OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }],
              },
            },
          },
        },
      },
    });
    if (!row) throw new NotFoundException({ messageKey: 'work_plan.not_found' });
    return toWorkPlanResource(row as WorkPlanWithCount);
  }

  async create(dto: CreateWorkPlanDto): Promise<WorkPlanResource> {
    return this.prisma.$transaction(async (tx) => {
      if (dto.is_default) {
        await tx.workPlan.updateMany({
          where: { isDefault: true },
          data: { isDefault: false },
        });
      }
      const created = await tx.workPlan.create({
        data: {
          id: this.idGen.generate(),
          name: dto.name,
          startTime: this.timeStringToDate(dto.start_time),
          endTime: this.timeStringToDate(dto.end_time),
          workingDays: dto.working_days,
          gracePeriodMinutes: dto.grace_period_minutes,
          permissionMinutes: dto.permission_minutes,
          isDefault: dto.is_default,
          isActive: dto.is_active,
        },
      });
      return toWorkPlanResource({ ...created, _count: { employeeWorkPlans: 0 } });
    });
  }

  async update(id: string, dto: UpdateWorkPlanDto): Promise<WorkPlanResource> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.workPlan.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException({ messageKey: 'work_plan.not_found' });

      if (dto.is_default === true && !existing.isDefault) {
        await tx.workPlan.updateMany({
          where: { isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }

      const data: Prisma.WorkPlanUpdateInput = {};
      if (dto.name !== undefined) data.name = dto.name;
      if (dto.start_time !== undefined) data.startTime = this.timeStringToDate(dto.start_time);
      if (dto.end_time !== undefined) data.endTime = this.timeStringToDate(dto.end_time);
      if (dto.working_days !== undefined) data.workingDays = dto.working_days;
      if (dto.grace_period_minutes !== undefined) data.gracePeriodMinutes = dto.grace_period_minutes;
      if (dto.permission_minutes !== undefined) data.permissionMinutes = dto.permission_minutes;
      if (dto.is_default !== undefined) data.isDefault = dto.is_default;
      if (dto.is_active !== undefined) data.isActive = dto.is_active;

      await tx.workPlan.update({ where: { id }, data });
      return this.getWithTx(tx, id);
    });
  }

  async remove(id: string): Promise<{ id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.workPlan.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException({ messageKey: 'work_plan.not_found' });

      const today = this.time.today().toDate();
      // "Currently assigned" = effectiveFrom is in the past or today AND
      // effectiveTo is null/future. Future-dated assignments (effectiveFrom > today)
      // do NOT block deletion — they haven't started yet.
      const activeCount = await tx.employeeWorkPlan.count({
        where: {
          workPlanId: id,
          effectiveFrom: { lte: today },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }],
        },
      });
      if (activeCount > 0) {
        throw new ConflictException({
          message: 'Work plan has active employee assignments',
          errors: { employee_assignments_count: [String(activeCount)] },
        });
      }

      await tx.workPlan.delete({ where: { id } });
      return { id };
    });
  }

  async assignEmployees(
    workPlanId: string,
    dto: AssignWorkPlanDto,
  ): Promise<{ assigned_count: number; ended_count: number }> {
    return this.prisma.$transaction(async (tx) => {
      const plan = await tx.workPlan.findUnique({ where: { id: workPlanId } });
      if (!plan) throw new NotFoundException({ messageKey: 'work_plan.not_found' });

      const employees = await tx.employee.findMany({
        where: { id: { in: dto.employee_ids }, deletedAt: null },
        select: { id: true },
      });
      if (employees.length !== dto.employee_ids.length) {
        throw new NotFoundException('One or more employees not found');
      }

      const newFrom = new Date(dto.effective_from);
      const dayBefore = new Date(newFrom.getTime() - 24 * 60 * 60 * 1000);
      const newTo = dto.effective_to ? new Date(dto.effective_to) : null;

      let ended = 0;
      let assigned = 0;

      for (const employeeId of dto.employee_ids) {
        const overlapping = await tx.employeeWorkPlan.findMany({
          where: {
            employeeId,
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: newFrom } }],
          },
        });

        for (const row of overlapping) {
          if (row.effectiveFrom > newFrom) {
            throw new BadRequestException(
              'Cannot assign a work plan that starts before an existing assignment for the same employee',
            );
          }
          await tx.employeeWorkPlan.update({
            where: { id: row.id },
            data: { effectiveTo: dayBefore },
          });
          ended += 1;
        }

        await tx.employeeWorkPlan.create({
          data: {
            id: this.idGen.generate(),
            employeeId,
            workPlanId,
            effectiveFrom: newFrom,
            effectiveTo: newTo,
          },
        });
        assigned += 1;
      }

      return { assigned_count: assigned, ended_count: ended };
    });
  }

  private async getWithTx(tx: Prisma.TransactionClient, id: string): Promise<WorkPlanResource> {
    const today = this.time.today().toDate();
    const row = await tx.workPlan.findUniqueOrThrow({
      where: { id },
      include: {
        _count: {
          select: {
            employeeWorkPlans: {
              where: {
                effectiveFrom: { lte: today },
                OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }],
              },
            },
          },
        },
      },
    });
    return toWorkPlanResource(row as WorkPlanWithCount);
  }

  private timeStringToDate(hm: string): Date {
    const [h, m] = hm.split(':').map(Number);
    // Prisma @db.Time stores only the time component; date part ignored.
    return new Date(Date.UTC(1970, 0, 1, h, m, 0, 0));
  }
}
