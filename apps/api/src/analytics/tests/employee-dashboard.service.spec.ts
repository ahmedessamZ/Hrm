import { Test, TestingModule } from '@nestjs/testing';
import { EmployeeDashboardService } from '../employee-dashboard.service';
import { PrismaService } from '../../prisma/prisma.service';
import { BalanceService } from '../../leave/balance.service';
import { NotificationService } from '../../notification/notification.service';
import { TimeService } from '../../common/time/time.service';

const mockPrisma = {
  attendance: { findUnique: jest.fn() },
  request: { count: jest.fn() },
  holiday: { findFirst: jest.fn() },
  employee: { findUnique: jest.fn() },
  vacationType: { findMany: jest.fn() },
};

const mockBalanceService = {
  calculateForYear: jest.fn(),
};

const mockNotificationService = {
  unreadCount: jest.fn(),
};

const mockTimeService = {
  zone: 'UTC',
  formatHms: jest.fn((d: import('dayjs').Dayjs) => d.utc().format('HH:mm:ss')),
};

describe('EmployeeDashboardService', () => {
  let service: EmployeeDashboardService;
  const EMPLOYEE_ID = 'employee-uuid-123';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmployeeDashboardService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: BalanceService, useValue: mockBalanceService },
        { provide: NotificationService, useValue: mockNotificationService },
        { provide: TimeService, useValue: mockTimeService },
      ],
    }).compile();

    service = module.get<EmployeeDashboardService>(EmployeeDashboardService);
    jest.clearAllMocks();
  });

  // ── getTodayAttendance ──────────────────────────────────────────────────────

  describe('getTodayAttendance', () => {
    it('returns is_checked_in = false with all nulls when no record exists', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(null);

      const result = await service.getTodayAttendance(EMPLOYEE_ID);
      expect(result).toEqual({
        is_checked_in: false,
        check_in_time: null,
        check_out_time: null,
        duration_minutes: null,
      });
    });

    it('returns is_checked_in = false when record exists but checkInTime is null', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue({ checkInTime: null, checkOutTime: null });

      const result = await service.getTodayAttendance(EMPLOYEE_ID);
      expect(result.is_checked_in).toBe(false);
    });

    it('returns is_checked_in = true with null check_out_time when not checked out', async () => {
      const checkIn = new Date('2026-04-27T09:05:00Z');
      mockPrisma.attendance.findUnique.mockResolvedValue({ checkInTime: checkIn, checkOutTime: null });

      const result = await service.getTodayAttendance(EMPLOYEE_ID);
      expect(result.is_checked_in).toBe(true);
      expect(result.check_in_time).toBe('09:05:00');
      expect(result.check_out_time).toBeNull();
      expect(typeof result.duration_minutes).toBe('number');
      expect(result.duration_minutes).toBeGreaterThanOrEqual(0);
    });

    it('returns fixed duration_minutes when checked out', async () => {
      const checkIn = new Date('2026-04-27T09:00:00Z');
      const checkOut = new Date('2026-04-27T13:00:00Z');
      mockPrisma.attendance.findUnique.mockResolvedValue({ checkInTime: checkIn, checkOutTime: checkOut });

      const result = await service.getTodayAttendance(EMPLOYEE_ID);
      expect(result.is_checked_in).toBe(true);
      expect(result.check_out_time).toBe('13:00:00');
      expect(result.duration_minutes).toBe(240);
    });
  });

  // ── getNextHoliday ──────────────────────────────────────────────────────────

  describe('getNextHoliday', () => {
    it('returns null when no future holidays exist', async () => {
      mockPrisma.holiday.findFirst.mockResolvedValue(null);
      const result = await service.getNextHoliday();
      expect(result).toBeNull();
    });

    it('returns holiday with correct days_until', async () => {
      const today = new Date();
      const futureDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 5));
      mockPrisma.holiday.findFirst.mockResolvedValue({
        id: 'holiday-id',
        name: 'National Day',
        date: futureDate,
      });

      const result = await service.getNextHoliday();
      expect(result).not.toBeNull();
      expect(result!.days_until).toBe(5);
      expect(result!.name).toBe('National Day');
      expect(result!.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  // ── getUpcomingBirthday ─────────────────────────────────────────────────────

  describe('getUpcomingBirthday', () => {
    it('returns null when employee has no date_of_birth', async () => {
      mockPrisma.employee.findUnique.mockResolvedValue({ dateOfBirth: null });
      const result = await service.getUpcomingBirthday(EMPLOYEE_ID);
      expect(result).toBeNull();
    });

    it('returns null when birthday is more than 30 days away', async () => {
      const now = new Date();
      const farFuture = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 60));
      mockPrisma.employee.findUnique.mockResolvedValue({ dateOfBirth: farFuture });

      const result = await service.getUpcomingBirthday(EMPLOYEE_ID);
      expect(result).toBeNull();
    });

    it('returns birthday info when within 30 days', async () => {
      const now = new Date();
      const soon = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 10));
      const dob = new Date(Date.UTC(1990, soon.getUTCMonth(), soon.getUTCDate()));
      mockPrisma.employee.findUnique.mockResolvedValue({ dateOfBirth: dob });

      const result = await service.getUpcomingBirthday(EMPLOYEE_ID);
      expect(result).not.toBeNull();
      expect(result!.days_until).toBe(10);
    });

    it('returns days_until = 0 when birthday is today', async () => {
      const now = new Date();
      const dob = new Date(Date.UTC(1990, now.getUTCMonth(), now.getUTCDate()));
      mockPrisma.employee.findUnique.mockResolvedValue({ dateOfBirth: dob });

      const result = await service.getUpcomingBirthday(EMPLOYEE_ID);
      expect(result).not.toBeNull();
      expect(result!.days_until).toBe(0);
    });
  });

  // ── getUnreadNotifications ──────────────────────────────────────────────────

  describe('getUnreadNotifications', () => {
    it('delegates to NotificationService.unreadCount', async () => {
      mockNotificationService.unreadCount.mockResolvedValue(3);
      const result = await service.getUnreadNotifications(EMPLOYEE_ID);
      expect(result).toBe(3);
      expect(mockNotificationService.unreadCount).toHaveBeenCalledWith(EMPLOYEE_ID);
    });

    it('returns 0 when no unread notifications', async () => {
      mockNotificationService.unreadCount.mockResolvedValue(0);
      expect(await service.getUnreadNotifications(EMPLOYEE_ID)).toBe(0);
    });
  });

  // ── getBalanceSummary ───────────────────────────────────────────────────────

  describe('getBalanceSummary', () => {
    it('returns empty array when no active vacation types', async () => {
      mockPrisma.vacationType.findMany.mockResolvedValue([]);
      const result = await service.getBalanceSummary(EMPLOYEE_ID);
      expect(result).toEqual([]);
    });

    it('filters out locked vacation types (unlocked = false)', async () => {
      mockPrisma.vacationType.findMany.mockResolvedValue([
        { id: 'vt-1', name: 'Annual Leave' },
        { id: 'vt-2', name: 'Sick Leave' },
      ]);
      mockBalanceService.calculateForYear
        .mockResolvedValueOnce({ total: 21, used: 5, pending: 0, available: 16, unlocked: true })
        .mockResolvedValueOnce({ total: 0, used: 0, pending: 0, available: 0, unlocked: false });

      const result = await service.getBalanceSummary(EMPLOYEE_ID);
      expect(result).toHaveLength(1);
      expect(result[0].leave_type).toBe('Annual Leave');
    });

    it('returns correct available = total - used - pending', async () => {
      mockPrisma.vacationType.findMany.mockResolvedValue([{ id: 'vt-1', name: 'Annual Leave' }]);
      mockBalanceService.calculateForYear.mockResolvedValue({
        total: 21,
        used: 5,
        pending: 3,
        available: 13,
        unlocked: true,
      });

      const result = await service.getBalanceSummary(EMPLOYEE_ID);
      expect(result[0]).toEqual({ leave_type: 'Annual Leave', total: 21, used: 5, pending: 3, available: 13 });
    });
  });
});
