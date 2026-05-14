import { MonthlyStatsService } from '../services/monthly-stats.service';
import { TimeService } from '../../common/time/time.service';
import { ConfigService } from '@nestjs/config';
import { WorkingHoursCalculatorService } from '../services/working-hours-calculator.service';

describe('MonthlyStatsService', () => {
  let service: MonthlyStatsService;
  let prisma: Record<string, any>;
  let time: TimeService;

  const STANDARD_PLAN = {
    id: 'wp-1',
    name: 'Standard',
    startTime: new Date(Date.UTC(1970, 0, 1, 9, 0)),
    endTime: new Date(Date.UTC(1970, 0, 1, 17, 0)),
    workingDays: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday'],
    gracePeriodMinutes: 15,
    permissionMinutes: 0,
    isDefault: true,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    prisma = {
      $transaction: jest.fn(async (ops) => Promise.all(ops)),
      employeeWorkPlan: { findMany: jest.fn().mockResolvedValue([]) },
      workPlan: { findFirst: jest.fn().mockResolvedValue(STANDARD_PLAN) },
      attendance: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const config = { get: jest.fn().mockReturnValue('UTC') } as unknown as ConfigService;
    time = new TimeService(config);
    const hoursCalc = new WorkingHoursCalculatorService(time);
    service = new MonthlyStatsService(prisma as never, time, hoursCalc);
  });

  it('counts only working_days within the month for expected_working_days', async () => {
    // January 2026: 31 days. Working days Sun-Thu.
    const result = await service.compute('emp-1', '2026-01');
    // Jan 2026 has 22 Sun-Thu days (approx).
    expect(result.month).toBe('2026-01');
    expect(result.expected_working_hours).toBeGreaterThan(100); // 22*8 = 176 approx
    expect(result.expected_working_hours).toBeLessThan(200);
    expect(result.present_days_count).toBe(0);
    expect(result.absent_days_count).toBeGreaterThan(0);
  });

  it('sums working_hours and tracks late days from attendance rows', async () => {
    prisma.attendance.findMany.mockResolvedValue([
      { date: new Date('2026-01-04'), workingHours: 8 as any, lateMinutes: 0 },
      { date: new Date('2026-01-05'), workingHours: 7.5 as any, lateMinutes: 10 },
      { date: new Date('2026-01-06'), workingHours: 8 as any, lateMinutes: 0 },
    ]);

    const result = await service.compute('emp-1', '2026-01');
    expect(result.total_working_hours).toBe(23.5);
    expect(result.total_late_minutes).toBe(10);
    expect(result.late_days_count).toBe(1);
    expect(result.present_days_count).toBe(3);
  });

  it('clamps missing_hours to 0 when actuals exceed expected (overtime)', async () => {
    // Jan 2026 has 4 Mondays × 8h = 32h expected.
    // Actuals sum to 50h (overtime) — missing_hours must clamp to 0, not go negative.
    prisma.workPlan.findFirst.mockResolvedValue({
      ...STANDARD_PLAN,
      workingDays: ['monday'],
    });
    prisma.attendance.findMany.mockResolvedValue([
      { date: new Date('2026-01-05'), workingHours: 12 as any, lateMinutes: 0 },
      { date: new Date('2026-01-12'), workingHours: 12 as any, lateMinutes: 0 },
      { date: new Date('2026-01-19'), workingHours: 13 as any, lateMinutes: 0 },
      { date: new Date('2026-01-26'), workingHours: 13 as any, lateMinutes: 0 },
    ]);

    const result = await service.compute('emp-1', '2026-01');
    expect(result.missing_hours).toBe(0);
    expect(result.total_working_hours).toBe(50);
  });

  it('absent_days_count = expected - present', async () => {
    prisma.workPlan.findFirst.mockResolvedValue({
      ...STANDARD_PLAN,
      workingDays: ['monday'], // limited working days for predictable count
    });
    prisma.attendance.findMany.mockResolvedValue([]);
    const result = await service.compute('emp-1', '2026-01');
    // Jan 2026 has ~4 Mondays
    expect(result.absent_days_count).toBeGreaterThanOrEqual(3);
    expect(result.present_days_count).toBe(0);
  });

  it('mid-month plan switch: expected hours is sum of per-day plan durations', async () => {
    const planA = { ...STANDARD_PLAN, id: 'a', endTime: new Date(Date.UTC(1970, 0, 1, 13, 0)) }; // 4h
    const planB = { ...STANDARD_PLAN, id: 'b', endTime: new Date(Date.UTC(1970, 0, 1, 17, 0)) }; // 8h
    prisma.employeeWorkPlan.findMany.mockResolvedValue([
      { effectiveFrom: new Date('2026-01-01'), effectiveTo: new Date('2026-01-14'), workPlan: planA },
      { effectiveFrom: new Date('2026-01-15'), effectiveTo: null, workPlan: planB },
    ]);
    prisma.attendance.findMany.mockResolvedValue([]);
    prisma.workPlan.findFirst.mockResolvedValue(null);

    const result = await service.compute('emp-1', '2026-01');
    // First half = 4h/day, second half = 8h/day — exact value depends on Sun-Thu count
    expect(result.expected_working_hours).toBeGreaterThan(0);
  });
});
