import { Injectable } from '@nestjs/common';
import type { WorkPlan } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { TimeService } from '../../common/time/time.service';
import { WorkingHoursCalculatorService } from './working-hours-calculator.service';
import type { EmployeeMonthlyStatsResponse } from '@hrm/types';
import dayjs from 'dayjs';

@Injectable()
export class MonthlyStatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: TimeService,
    private readonly hoursCalc: WorkingHoursCalculatorService,
  ) {}

  async compute(employeeId: string, yyyymm: string): Promise<EmployeeMonthlyStatsResponse> {
    const { start, end } = this.time.monthRange(yyyymm);

    // Load all assignments overlapping the month + the default plan as fallback.
    const [assignments, defaultPlan, rows] = await this.prisma.$transaction([
      this.prisma.employeeWorkPlan.findMany({
        where: {
          employeeId,
          effectiveFrom: { lte: end.toDate() },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: start.toDate() } }],
        },
        orderBy: { effectiveFrom: 'asc' },
        include: { workPlan: true },
      }),
      this.prisma.workPlan.findFirst({ where: { isDefault: true, isActive: true } }),
      this.prisma.attendance.findMany({
        where: {
          employeeId,
          date: { gte: start.toDate(), lte: end.toDate() },
        },
        select: { date: true, workingHours: true, lateMinutes: true },
      }),
    ]);

    // Day-walk: for each day in the month, resolve the plan and check if it's a working day
    let expectedWorkingDays = 0;
    let expectedWorkingHours = 0;

    for (let d = start; d.isBefore(end) || d.isSame(end, 'day'); d = d.add(1, 'day')) {
      const plan = this.resolvePlanForDate(d, assignments, defaultPlan);
      if (!plan) continue;

      const workingDays = (plan.workingDays as unknown as string[]) ?? [];
      if (this.time.isWorkingDay(d, workingDays)) {
        expectedWorkingDays += 1;
        expectedWorkingHours += this.hoursCalc.expectedHours(plan);
      }
    }
    expectedWorkingHours = Math.round(expectedWorkingHours * 100) / 100;

    const totalWorkingHours = rows.reduce(
      (sum, r) => sum + (r.workingHours !== null ? Number(r.workingHours) : 0),
      0,
    );
    const totalLateMinutes = rows
      .filter((r) => r.lateMinutes > 0)
      .reduce((sum, r) => sum + r.lateMinutes, 0);
    const lateDaysCount = rows.filter((r) => r.lateMinutes > 0).length;
    const presentDaysCount = rows.length;
    const missingHours = Math.max(
      0,
      Math.round((expectedWorkingHours - totalWorkingHours) * 100) / 100,
    );
    // Note: present_days_count may exceed expected_working_days if the employee
    // has attendance rows on non-working days (e.g., admin-entered weekend work
    // or voluntary check-ins). absent_days_count is clamped at 0 so the figures
    // never go negative, but clients should not assume present + absent == expected.
    const absentDaysCount = Math.max(0, expectedWorkingDays - presentDaysCount);

    return {
      month: yyyymm,
      total_working_hours: Math.round(totalWorkingHours * 100) / 100,
      expected_working_hours: expectedWorkingHours,
      missing_hours: missingHours,
      total_late_minutes: totalLateMinutes,
      late_days_count: lateDaysCount,
      present_days_count: presentDaysCount,
      absent_days_count: absentDaysCount,
    };
  }

  private resolvePlanForDate(
    d: dayjs.Dayjs,
    assignments: Array<{ workPlan: WorkPlan; effectiveFrom: Date; effectiveTo: Date | null }>,
    fallback: WorkPlan | null,
  ): WorkPlan | null {
    const active = assignments.find((a) => {
      const from = dayjs(a.effectiveFrom);
      const to = a.effectiveTo ? dayjs(a.effectiveTo) : null;
      return (d.isSame(from, 'day') || d.isAfter(from, 'day')) &&
        (!to || d.isSame(to, 'day') || d.isBefore(to, 'day'));
    });
    return active?.workPlan ?? fallback;
  }
}
