import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { HolidayService } from '../holiday/holiday.service';
import { utcIsoDate } from '../common/time/utc-date';
import type { AdminOverviewData, UpcomingBirthdayItem } from './entities/admin-overview.entity';

interface BirthdayRow {
  id: string;
  name: string;
  employee_id: string;
  date_of_birth: Date;
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly holidayService: HolidayService,
  ) {}

  // ── Private helpers ──────────────────────────────────────────────────────────

  private startOfTodayUtc(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }

  private isWeekdayMatch(date: Date, workingDays: string[]): boolean {
    const dowNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const dow = dowNames[date.getUTCDay()];
    return workingDays.map((d) => d.toLowerCase()).includes(dow);
  }

  private async getDefaultWorkPlan(): Promise<{ workingDays: string[] } | null> {
    const plan = await this.prisma.workPlan.findFirst({
      where: { isDefault: true, isActive: true },
      select: { workingDays: true },
    });
    if (!plan) return null;
    return { workingDays: plan.workingDays as string[] };
  }

  private async workingDaysElapsedThisMonth(): Promise<number> {
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const yesterday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));

    if (yesterday < monthStart) return 0;

    const plan = await this.getDefaultWorkPlan();
    if (!plan) return 0;

    const holidays = await this.holidayService.getHolidayDatesForRange(monthStart, yesterday);
    const holidaySet = new Set(holidays.map((d) => utcIsoDate(d)));

    let count = 0;
    let cur = new Date(monthStart.getTime());
    while (cur <= yesterday) {
      if (this.isWeekdayMatch(cur, plan.workingDays) && !holidaySet.has(utcIsoDate(cur))) {
        count++;
      }
      cur = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth(), cur.getUTCDate() + 1));
    }
    return count;
  }

  private daysUntilBirthday(dob: Date): number {
    const now = new Date();
    const todayUTC = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    let bday = Date.UTC(now.getUTCFullYear(), dob.getUTCMonth(), dob.getUTCDate());
    if (bday < todayUTC) {
      bday = Date.UTC(now.getUTCFullYear() + 1, dob.getUTCMonth(), dob.getUTCDate());
    }
    return Math.round((bday - todayUTC) / 86400000);
  }

  // ── Public methods ───────────────────────────────────────────────────────────

  async getHeadcount(): Promise<number> {
    return this.prisma.employee.count({ where: { status: 'active' } });
  }

  async getIsWorkingDay(): Promise<boolean> {
    const plan = await this.getDefaultWorkPlan();
    if (!plan) return false;

    const today = this.startOfTodayUtc();
    if (!this.isWeekdayMatch(today, plan.workingDays)) return false;

    const holidays = await this.holidayService.getHolidayDatesForRange(today, today);
    return holidays.length === 0;
  }

  async getActiveToday(): Promise<number> {
    const today = this.startOfTodayUtc();
    return this.prisma.attendance.count({ where: { date: today, checkInTime: { not: null } } });
  }

  async getPendingRequests(): Promise<number> {
    return this.prisma.request.count({ where: { status: 'pending' } });
  }

  async getOpenPositions(): Promise<number> {
    return this.prisma.jobOpening.count({ where: { status: 'open', deletedAt: null } });
  }

  async getUpcomingBirthdays(): Promise<UpcomingBirthdayItem[]> {
    const now = new Date();
    const pairs: { month: number; day: number }[] = [];

    for (let i = 0; i < 7; i++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + i));
      pairs.push({ month: d.getUTCMonth() + 1, day: d.getUTCDate() });
    }

    const conditions = pairs
      .map(
        ({ month, day }) =>
          Prisma.sql`(EXTRACT(MONTH FROM date_of_birth) = ${month} AND EXTRACT(DAY FROM date_of_birth) = ${day})`,
      );

    const whereClause = Prisma.join(conditions, ' OR ');

    const rows = await this.prisma.$queryRaw<BirthdayRow[]>`
      SELECT id, name, employee_id, date_of_birth
      FROM employees
      WHERE status = 'active'
        AND date_of_birth IS NOT NULL
        AND (${whereClause})
    `;

    return rows
      .map((row) => ({
        id: row.id,
        name: row.name,
        employee_id: row.employee_id,
        date_of_birth: utcIsoDate(new Date(row.date_of_birth)),
        days_until: this.daysUntilBirthday(new Date(row.date_of_birth)),
      }))
      .sort((a, b) => a.days_until - b.days_until)
      .slice(0, 10);
  }

  async getAttendanceRateThisMonth(): Promise<number> {
    const workingDaysElapsed = await this.workingDaysElapsedThisMonth();
    if (workingDaysElapsed === 0) return 0;

    const headcount = await this.getHeadcount();
    if (headcount === 0) return 0;

    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const today = this.startOfTodayUtc();

    const checkIns = await this.prisma.attendance.count({
      where: { date: { gte: monthStart, lte: today }, checkInTime: { not: null } },
    });

    const rate = (checkIns / (workingDaysElapsed * headcount)) * 100;
    return Math.round(rate * 10) / 10;
  }

  async getOverview(): Promise<AdminOverviewData> {
    const [headcount, isWorkingDay, activeToday, pendingRequests, openPositions, upcomingBirthdays, attendanceRate] =
      await Promise.all([
        this.getHeadcount(),
        this.getIsWorkingDay(),
        this.getActiveToday(),
        this.getPendingRequests(),
        this.getOpenPositions(),
        this.getUpcomingBirthdays(),
        this.getAttendanceRateThisMonth(),
      ]);

    return {
      headcount,
      is_working_day: isWorkingDay,
      active_today: activeToday,
      absent_today: isWorkingDay ? headcount - activeToday : 0,
      pending_requests: pendingRequests,
      open_positions: openPositions,
      upcoming_birthdays: upcomingBirthdays,
      attendance_rate_this_month: attendanceRate,
    };
  }
}
