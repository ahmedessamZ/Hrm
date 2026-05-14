import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from '../leave/balance.service';
import { NotificationService } from '../notification/notification.service';
import { TimeService } from '../common/time/time.service';
import { utcIsoDate } from '../common/time/utc-date';
import type {
  TodayAttendance,
  NextHoliday,
  UpcomingBirthday,
  BalanceSummaryItem,
  EmployeeDashboardData,
} from './entities/employee-dashboard.entity';

@Injectable()
export class EmployeeDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly balanceService: BalanceService,
    private readonly notificationService: NotificationService,
    private readonly time: TimeService,
  ) {}

  // ── Private helpers ──────────────────────────────────────────────────────────

  private startOfTodayUtc(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }

  // ── Public methods ───────────────────────────────────────────────────────────

  async getTodayAttendance(employeeId: string): Promise<TodayAttendance> {
    const today = this.startOfTodayUtc();
    const record = await this.prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId, date: today } },
      select: { checkInTime: true, checkOutTime: true },
    });

    if (!record?.checkInTime) {
      return { is_checked_in: false, check_in_time: null, check_out_time: null, duration_minutes: null };
    }

    const ref = record.checkOutTime ?? new Date();
    const durationMinutes = Math.floor((ref.getTime() - record.checkInTime.getTime()) / 60000);

    return {
      is_checked_in: true,
      check_in_time: this.time.formatHms(dayjs(record.checkInTime)),
      check_out_time: record.checkOutTime ? this.time.formatHms(dayjs(record.checkOutTime)) : null,
      duration_minutes: durationMinutes,
    };
  }

  async getPendingRequestsCount(employeeId: string): Promise<number> {
    return this.prisma.request.count({ where: { employeeId, status: 'pending' } });
  }

  async getNextHoliday(): Promise<NextHoliday | null> {
    const today = this.startOfTodayUtc();
    const holiday = await this.prisma.holiday.findFirst({
      where: { date: { gte: today }, isActive: true },
      orderBy: { date: 'asc' },
    });

    if (!holiday) return null;

    const daysUntil = Math.round((holiday.date.getTime() - today.getTime()) / 86400000);
    return {
      id: holiday.id,
      name: holiday.name,
      date: utcIsoDate(holiday.date),
      days_until: daysUntil,
    };
  }

  async getUpcomingBirthday(employeeId: string): Promise<UpcomingBirthday | null> {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { dateOfBirth: true },
    });

    if (!employee?.dateOfBirth) return null;

    const dob = employee.dateOfBirth;
    const now = new Date();
    const todayUTC = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    let bday = Date.UTC(now.getUTCFullYear(), dob.getUTCMonth(), dob.getUTCDate());
    if (bday < todayUTC) {
      bday = Date.UTC(now.getUTCFullYear() + 1, dob.getUTCMonth(), dob.getUTCDate());
    }

    const daysUntil = Math.round((bday - todayUTC) / 86400000);
    if (daysUntil > 30) return null;

    return { date_of_birth: utcIsoDate(dob), days_until: daysUntil };
  }

  async getUnreadNotifications(employeeId: string): Promise<number> {
    return this.notificationService.unreadCount(employeeId);
  }

  async getBalanceSummary(employeeId: string): Promise<BalanceSummaryItem[]> {
    const vacationTypes = await this.prisma.vacationType.findMany({ where: { isActive: true } });
    if (vacationTypes.length === 0) return [];

    const currentYear = new Date().getFullYear();
    const results = await Promise.all(
      vacationTypes.map((vt) => this.balanceService.calculateForYear(employeeId, vt.id, currentYear)),
    );

    return vacationTypes
      .map((vt, i) => ({ vt, balance: results[i] }))
      .filter(({ balance }) => balance.unlocked)
      .map(({ vt, balance }) => ({
        leave_type: vt.name,
        total: balance.total,
        used: balance.used,
        pending: balance.pending,
        available: balance.available,
      }));
  }

  async getDashboard(employeeId: string): Promise<EmployeeDashboardData> {
    const [todayAttendance, pendingRequestsCount, nextHoliday, upcomingBirthday, unreadNotifications, balanceSummary] =
      await Promise.all([
        this.getTodayAttendance(employeeId),
        this.getPendingRequestsCount(employeeId),
        this.getNextHoliday(),
        this.getUpcomingBirthday(employeeId),
        this.getUnreadNotifications(employeeId),
        this.getBalanceSummary(employeeId),
      ]);

    return {
      today_attendance: todayAttendance,
      pending_requests_count: pendingRequestsCount,
      next_holiday: nextHoliday,
      upcoming_birthday: upcomingBirthday,
      unread_notifications: unreadNotifications,
      balance_summary: balanceSummary,
    };
  }
}
