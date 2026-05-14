import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import { PrismaService } from '../prisma/prisma.service';
import { WorkPlanResolverService } from '../attendance/services/work-plan-resolver.service';
import { HolidayLookupService } from './holiday-lookup.service';
import type { Prisma } from '@prisma/client';

dayjs.extend(isoWeek);

interface YearBalance {
  total: number;
  used: number;
  pending: number;
  available: number;
  unlocked: boolean;
}

@Injectable()
export class BalanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workPlanResolver: WorkPlanResolverService,
    private readonly holidayLookup: HolidayLookupService,
  ) {}

  async workingDatesInRange(
    employeeId: string,
    startDate: Date,
    endDate: Date,
    tx?: Prisma.TransactionClient,
  ): Promise<string[]> {
    const start = dayjs(startDate);
    const end = dayjs(endDate);
    const yearSet = new Set<number>();
    let cur = start;
    while (!cur.isAfter(end)) {
      yearSet.add(cur.year());
      cur = cur.add(1, 'day');
    }

    const holidaySets = await Promise.all(
      [...yearSet].map(async (yr) => {
        const dates = await this.holidayLookup.getHolidayDates(yr);
        return dates;
      }),
    );
    const allHolidays = new Set<string>();
    for (const hs of holidaySets) {
      for (const d of hs) allHolidays.add(d);
    }

    const workingDates: string[] = [];
    cur = start;
    while (!cur.isAfter(end)) {
      const dateStr = cur.format('YYYY-MM-DD');
      if (!allHolidays.has(dateStr)) {
        try {
          const plan = await this.workPlanResolver.resolveForEmployee(employeeId, cur, tx as Prisma.TransactionClient | undefined);
          const workingDays: string[] = Array.isArray(plan.workingDays)
            ? (plan.workingDays as string[])
            : [];
          const dowMap: Record<number, string> = {
            0: 'sunday', 1: 'monday', 2: 'tuesday', 3: 'wednesday',
            4: 'thursday', 5: 'friday', 6: 'saturday',
          };
          const dow = dowMap[cur.day()];
          if (workingDays.map((d) => d.toLowerCase()).includes(dow)) {
            workingDates.push(dateStr);
          }
        } catch {
          // No work plan assigned — skip date
        }
      }
      cur = cur.add(1, 'day');
    }
    return workingDates;
  }

  daysInYear(year: number, workingDates: string[]): number {
    return workingDates.filter((d) => d.startsWith(String(year))).length;
  }

  daysInMonth(yearMonth: string, workingDates: string[]): number {
    return workingDates.filter((d) => d.startsWith(yearMonth)).length;
  }

  daysInIsoWeek(isoWeekKey: string, workingDates: string[]): number {
    return workingDates.filter((d) => {
      const dt = dayjs(d);
      const yr = dt.isoWeekYear();
      const wk = dt.isoWeek();
      const key = `${yr}-W${String(wk).padStart(2, '0')}`;
      return key === isoWeekKey;
    }).length;
  }

  async calculateForYear(
    employeeId: string,
    vacationTypeId: string,
    year: number,
    tx?: Prisma.TransactionClient,
  ): Promise<YearBalance> {
    const db = tx ?? this.prisma;

    const [vt, employee] = await Promise.all([
      db.vacationType.findUniqueOrThrow({ where: { id: vacationTypeId } }),
      db.employee.findUniqueOrThrow({ where: { id: employeeId } }),
    ]);

    const joinDate = dayjs(employee.companyDateOfJoining);
    const yearStart = dayjs(`${year}-01-01`);
    const yearEnd = dayjs(`${year}-12-31`);

    // Unlock: compare join date + unlock_after_months against today (not year start)
    const today = dayjs();
    const unlocked =
      vt.unlockAfterMonths === 0 ||
      joinDate.add(vt.unlockAfterMonths, 'month').isBefore(today.add(1, 'day'));

    if (!unlocked) {
      return { total: 0, used: 0, pending: 0, available: 0, unlocked: false };
    }

    // Proration: spec formula — floor(balance * months_remaining / 12)
    // months_remaining = 12 - joining_month + 1 (1-based month)
    let total = vt.balance;
    if (joinDate.year() === year && joinDate.isAfter(yearStart)) {
      const joiningMonth = joinDate.month() + 1; // dayjs .month() is 0-based
      const monthsRemaining = 12 - joiningMonth + 1;
      total = Math.floor((vt.balance * monthsRemaining) / 12);
    }

    const requests = await db.request.findMany({
      where: {
        employeeId,
        vacationTypeId,
        status: { in: ['approved', 'pending', 'escalated'] },
        type: 'vacation',
      },
      select: {
        id: true,
        status: true,
        startDate: true,
        endDate: true,
        totalDays: true,
      },
    });

    const overlaps = requests.flatMap((req) => {
      if (!req.startDate || !req.endDate) return [];
      const reqStart = dayjs(req.startDate);
      const reqEnd = dayjs(req.endDate);
      const overlapStart = reqStart.isBefore(yearStart) ? yearStart : reqStart;
      const overlapEnd = reqEnd.isAfter(yearEnd) ? yearEnd : reqEnd;
      if (overlapStart.isAfter(overlapEnd)) return [];
      return [{ status: req.status, overlapStart, overlapEnd }];
    });

    const counts = await Promise.all(
      overlaps.map(({ overlapStart, overlapEnd }) =>
        this.workingDatesInRange(
          employeeId,
          overlapStart.toDate(),
          overlapEnd.toDate(),
          tx,
        ).then((dates) => dates.length),
      ),
    );

    let used = 0;
    let pending = 0;
    for (let i = 0; i < overlaps.length; i++) {
      if (overlaps[i].status === 'approved') {
        used += counts[i];
      } else {
        pending += counts[i];
      }
    }

    const available = Math.max(0, total - used - pending);
    return { total, used, pending, available, unlocked: true };
  }
}
