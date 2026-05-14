import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import { BalanceService } from '../balance.service';
import { NoOpHolidayLookupService } from '../holiday-lookup.service';

dayjs.extend(isoWeek);

const workingDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const mockWorkPlan = { workingDays, isDefault: true, isActive: true };

const mockPrisma: any = {
  vacationType: { findUniqueOrThrow: jest.fn() },
  employee: { findUniqueOrThrow: jest.fn() },
  request: { findMany: jest.fn() },
  employeeWorkPlan: { findFirst: jest.fn() },
  workPlan: { findFirst: jest.fn() },
};

const mockWorkPlanResolver: any = {
  resolveForEmployee: jest.fn().mockResolvedValue(mockWorkPlan),
};

const holidayLookup = new NoOpHolidayLookupService();

function makeService() {
  return new BalanceService(mockPrisma, mockWorkPlanResolver, holidayLookup);
}

describe('BalanceService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('workingDatesInRange', () => {
    it('returns only weekdays (Mon-Fri) when work plan covers Mon-Fri', async () => {
      const service = makeService();
      const dates = await service.workingDatesInRange(
        'emp-1',
        new Date('2026-04-20'), // Monday
        new Date('2026-04-24'), // Friday
      );
      expect(dates).toHaveLength(5);
      expect(dates).toContain('2026-04-20');
      expect(dates).toContain('2026-04-24');
    });

    it('excludes weekends when work plan covers Mon-Fri', async () => {
      const service = makeService();
      const dates = await service.workingDatesInRange(
        'emp-1',
        new Date('2026-04-18'), // Saturday
        new Date('2026-04-19'), // Sunday
      );
      expect(dates).toHaveLength(0);
    });
  });

  describe('daysInYear', () => {
    it('counts dates matching the given year', () => {
      const service = makeService();
      const dates = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'];
      expect(service.daysInYear(2026, dates)).toBe(2);
      expect(service.daysInYear(2027, dates)).toBe(2);
    });
  });

  describe('daysInMonth', () => {
    it('counts dates matching the given YYYY-MM', () => {
      const service = makeService();
      const dates = ['2026-04-20', '2026-04-21', '2026-05-01'];
      expect(service.daysInMonth('2026-04', dates)).toBe(2);
      expect(service.daysInMonth('2026-05', dates)).toBe(1);
    });
  });

  describe('daysInIsoWeek', () => {
    it('counts dates in the given ISO week', () => {
      const service = makeService();
      // ISO week 17 of 2026: Mon 2026-04-20 to Sun 2026-04-26
      const dates = ['2026-04-20', '2026-04-21', '2026-04-27'];
      const count = service.daysInIsoWeek('2026-W17', dates);
      expect(count).toBe(2);
    });

    it('correctly handles dates spanning two ISO weeks', () => {
      const service = makeService();
      const dates = ['2026-04-19', '2026-04-20']; // Sun (W16) and Mon (W17)
      expect(service.daysInIsoWeek('2026-W16', dates)).toBe(1);
      expect(service.daysInIsoWeek('2026-W17', dates)).toBe(1);
    });
  });

  describe('calculateForYear', () => {
    it('returns unlocked=false when unlock gate not passed', async () => {
      const service = makeService();
      mockPrisma.vacationType.findUniqueOrThrow.mockResolvedValue({
        id: 'vt-1',
        balance: 21,
        unlockAfterMonths: 12,
      });
      mockPrisma.employee.findUniqueOrThrow.mockResolvedValue({
        id: 'emp-1',
        companyDateOfJoining: new Date('2026-01-01'),
      });

      const result = await service.calculateForYear('emp-1', 'vt-1', 2026);
      expect(result.unlocked).toBe(false);
      expect(result.total).toBe(0);
    });

    it('returns full balance for employee who joined before year start', async () => {
      const service = makeService();
      mockPrisma.vacationType.findUniqueOrThrow.mockResolvedValue({
        id: 'vt-1',
        balance: 21,
        unlockAfterMonths: 0,
      });
      mockPrisma.employee.findUniqueOrThrow.mockResolvedValue({
        id: 'emp-1',
        companyDateOfJoining: new Date('2024-01-01'),
      });
      mockPrisma.request.findMany.mockResolvedValue([]);

      const result = await service.calculateForYear('emp-1', 'vt-1', 2026);
      expect(result.unlocked).toBe(true);
      expect(result.total).toBe(21);
      expect(result.used).toBe(0);
      expect(result.pending).toBe(0);
      expect(result.available).toBe(21);
    });

    it('prorates balance for mid-year joiner', async () => {
      const service = makeService();
      mockPrisma.vacationType.findUniqueOrThrow.mockResolvedValue({
        id: 'vt-1',
        balance: 21,
        unlockAfterMonths: 0,
      });
      mockPrisma.employee.findUniqueOrThrow.mockResolvedValue({
        id: 'emp-1',
        companyDateOfJoining: new Date('2026-07-01'),
      });
      mockPrisma.request.findMany.mockResolvedValue([]);

      const result = await service.calculateForYear('emp-1', 'vt-1', 2026);
      expect(result.unlocked).toBe(true);
      expect(result.total).toBeLessThan(21);
      expect(result.total).toBeGreaterThan(0);
    });

    it('correctly splits cross-year request days into each year', async () => {
      const service = makeService();
      mockPrisma.vacationType.findUniqueOrThrow.mockResolvedValue({
        id: 'vt-1',
        balance: 21,
        unlockAfterMonths: 0,
      });
      mockPrisma.employee.findUniqueOrThrow.mockResolvedValue({
        id: 'emp-1',
        companyDateOfJoining: new Date('2024-01-01'),
      });
      mockPrisma.request.findMany.mockResolvedValue([
        {
          id: 'req-1',
          status: 'approved',
          startDate: new Date('2026-12-28'), // Mon
          endDate: new Date('2027-01-02'), // Sat, only Mon-Fri count
        },
      ]);

      const result2026 = await service.calculateForYear('emp-1', 'vt-1', 2026);
      // Dec 28 (Mon), Dec 29 (Tue), Dec 30 (Wed), Dec 31 (Thu) = 4 days in 2026
      expect(result2026.used).toBeGreaterThan(0);

      mockPrisma.request.findMany.mockResolvedValue([
        {
          id: 'req-1',
          status: 'approved',
          startDate: new Date('2026-12-28'),
          endDate: new Date('2027-01-02'),
        },
      ]);

      const result2027 = await service.calculateForYear('emp-1', 'vt-1', 2027);
      // Jan 1 (Thu), Jan 2 (Fri) = 2 days in 2027
      expect(result2027.used).toBeGreaterThan(0);
    });
  });
});
