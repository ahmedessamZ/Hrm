import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsService } from '../analytics.service';
import { PrismaService } from '../../prisma/prisma.service';
import { HolidayService } from '../../holiday/holiday.service';

const mockPrisma = {
  employee: { count: jest.fn() },
  attendance: { count: jest.fn() },
  request: { count: jest.fn() },
  jobOpening: { count: jest.fn() },
  workPlan: { findFirst: jest.fn() },
  $queryRaw: jest.fn(),
};

const mockHolidayService = {
  getHolidayDatesForRange: jest.fn(),
};

describe('AnalyticsService', () => {
  let service: AnalyticsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: HolidayService, useValue: mockHolidayService },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
    jest.clearAllMocks();
  });

  // ── getIsWorkingDay ─────────────────────────────────────────────────────────

  describe('getIsWorkingDay', () => {
    it('returns true on a working weekday with no holiday', async () => {
      // Force today to be a Monday in UTC by mocking Date internals via workPlan
      mockPrisma.workPlan.findFirst.mockResolvedValue({
        workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
      });
      mockHolidayService.getHolidayDatesForRange.mockResolvedValue([]);

      // We cannot easily control what day "today" is, but we can verify the
      // logic path: if plan exists and today is in workingDays and no holiday → true.
      // Use a spy to override isWeekdayMatch to return true.
      jest.spyOn(service as any, 'isWeekdayMatch').mockReturnValue(true);

      const result = await service.getIsWorkingDay();
      expect(result).toBe(true);
    });

    it('returns false when no default work plan exists', async () => {
      mockPrisma.workPlan.findFirst.mockResolvedValue(null);

      const result = await service.getIsWorkingDay();
      expect(result).toBe(false);
    });

    it('returns false when today is not a working weekday', async () => {
      mockPrisma.workPlan.findFirst.mockResolvedValue({
        workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
      });
      jest.spyOn(service as any, 'isWeekdayMatch').mockReturnValue(false);

      const result = await service.getIsWorkingDay();
      expect(result).toBe(false);
    });

    it('returns false when today is a holiday', async () => {
      mockPrisma.workPlan.findFirst.mockResolvedValue({
        workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
      });
      jest.spyOn(service as any, 'isWeekdayMatch').mockReturnValue(true);
      mockHolidayService.getHolidayDatesForRange.mockResolvedValue([new Date()]);

      const result = await service.getIsWorkingDay();
      expect(result).toBe(false);
    });
  });

  // ── workingDaysElapsedThisMonth ─────────────────────────────────────────────

  describe('workingDaysElapsedThisMonth (via getAttendanceRateThisMonth)', () => {
    it('returns 0 rate when no working days elapsed (1st of month)', async () => {
      jest.spyOn(service as any, 'workingDaysElapsedThisMonth').mockResolvedValue(0);

      const result = await service.getAttendanceRateThisMonth();
      expect(result).toBe(0);
    });

    it('returns 0 rate when headcount is 0', async () => {
      jest.spyOn(service as any, 'workingDaysElapsedThisMonth').mockResolvedValue(5);
      mockPrisma.employee.count.mockResolvedValue(0);

      const result = await service.getAttendanceRateThisMonth();
      expect(result).toBe(0);
    });

    it('calculates correct attendance rate rounded to 1 decimal', async () => {
      jest.spyOn(service as any, 'workingDaysElapsedThisMonth').mockResolvedValue(10);
      mockPrisma.employee.count.mockResolvedValue(20);
      mockPrisma.attendance.count.mockResolvedValue(185);

      // rate = (185 / (10 * 20)) * 100 = (185/200) * 100 = 92.5
      const result = await service.getAttendanceRateThisMonth();
      expect(result).toBe(92.5);
    });

    it('rounds to 1 decimal place', async () => {
      jest.spyOn(service as any, 'workingDaysElapsedThisMonth').mockResolvedValue(3);
      mockPrisma.employee.count.mockResolvedValue(7);
      mockPrisma.attendance.count.mockResolvedValue(19);

      // rate = (19 / (3 * 7)) * 100 = (19/21) * 100 ≈ 90.476... → 90.5
      const result = await service.getAttendanceRateThisMonth();
      expect(result).toBe(90.5);
    });
  });

  // ── getOpenPositions ────────────────────────────────────────────────────────

  describe('getOpenPositions', () => {
    it('returns count of open positions', async () => {
      mockPrisma.jobOpening.count.mockResolvedValue(4);
      expect(await service.getOpenPositions()).toBe(4);
    });

    it('returns 0 when no open positions exist', async () => {
      mockPrisma.jobOpening.count.mockResolvedValue(0);
      expect(await service.getOpenPositions()).toBe(0);
    });
  });

  // ── getUpcomingBirthdays ────────────────────────────────────────────────────

  describe('getUpcomingBirthdays', () => {
    it('returns empty array when no birthdays in next 7 days', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([]);
      const result = await service.getUpcomingBirthdays();
      expect(result).toEqual([]);
    });

    it('limits results to 10 and sorts by days_until ascending', async () => {
      // 12 employees with birthday today (days_until = 0)
      const rows = Array.from({ length: 12 }, (_, i) => ({
        id: `id-${i}`,
        name: `Employee ${i}`,
        employee_id: `EMP00${i}`,
        date_of_birth: new Date(),
      }));
      mockPrisma.$queryRaw.mockResolvedValue(rows);

      const result = await service.getUpcomingBirthdays();
      expect(result).toHaveLength(10);
      expect(result[0].days_until).toBe(0);
    });

    it('formats date_of_birth as YYYY-MM-DD string', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([
        { id: 'abc', name: 'Test', employee_id: 'EMP001', date_of_birth: new Date('2000-06-15') },
      ]);
      const result = await service.getUpcomingBirthdays();
      expect(result[0].date_of_birth).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  // ── getOverview composition ─────────────────────────────────────────────────

  describe('getOverview', () => {
    it('sets absent_today to 0 when is_working_day is false', async () => {
      jest.spyOn(service, 'getHeadcount').mockResolvedValue(50);
      jest.spyOn(service, 'getIsWorkingDay').mockResolvedValue(false);
      jest.spyOn(service, 'getActiveToday').mockResolvedValue(10);
      jest.spyOn(service, 'getPendingRequests').mockResolvedValue(3);
      jest.spyOn(service, 'getOpenPositions').mockResolvedValue(2);
      jest.spyOn(service, 'getUpcomingBirthdays').mockResolvedValue([]);
      jest.spyOn(service, 'getAttendanceRateThisMonth').mockResolvedValue(0);

      const result = await service.getOverview();
      expect(result.absent_today).toBe(0);
      expect(result.is_working_day).toBe(false);
    });

    it('sets absent_today = headcount - active_today when is_working_day is true', async () => {
      jest.spyOn(service, 'getHeadcount').mockResolvedValue(50);
      jest.spyOn(service, 'getIsWorkingDay').mockResolvedValue(true);
      jest.spyOn(service, 'getActiveToday').mockResolvedValue(35);
      jest.spyOn(service, 'getPendingRequests').mockResolvedValue(0);
      jest.spyOn(service, 'getOpenPositions').mockResolvedValue(0);
      jest.spyOn(service, 'getUpcomingBirthdays').mockResolvedValue([]);
      jest.spyOn(service, 'getAttendanceRateThisMonth').mockResolvedValue(70.0);

      const result = await service.getOverview();
      expect(result.absent_today).toBe(15);
      expect(result.is_working_day).toBe(true);
    });
  });
});
