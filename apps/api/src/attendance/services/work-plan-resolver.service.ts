import { BadRequestException, Injectable } from '@nestjs/common';
import { Dayjs } from 'dayjs';
import { PrismaService } from '../../prisma/prisma.service';
import type { Prisma, WorkPlan } from '@prisma/client';

/**
 * Resolves which WorkPlan applies to a given employee on a given date.
 * Precedence:
 *   1. Most recent employee_work_plans row with effective_from <= date
 *      AND (effective_to IS NULL OR effective_to >= date)
 *   2. The system default work plan (is_default = true)
 *   3. Throws BadRequestException('No work plan assigned')
 */
@Injectable()
export class WorkPlanResolverService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveForEmployee(
    employeeId: string,
    onDate: Dayjs,
    tx?: Prisma.TransactionClient,
  ): Promise<WorkPlan> {
    const db = tx ?? this.prisma;
    const date = onDate.toDate();

    const assignment = await db.employeeWorkPlan.findFirst({
      where: {
        employeeId,
        effectiveFrom: { lte: date },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }],
      },
      orderBy: { effectiveFrom: 'desc' },
      include: { workPlan: true },
    });

    if (assignment?.workPlan) {
      return assignment.workPlan;
    }

    const fallback = await db.workPlan.findFirst({
      where: { isDefault: true, isActive: true },
    });

    if (fallback) return fallback;

    throw new BadRequestException('No work plan assigned');
  }
}
