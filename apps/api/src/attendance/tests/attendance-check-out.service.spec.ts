import { BadRequestException } from '@nestjs/common';
import { AttendanceService } from '../attendance.service';
import { TimeService } from '../../common/time/time.service';
import { ConfigService } from '@nestjs/config';
import { WorkingHoursCalculatorService } from '../services/working-hours-calculator.service';

describe('AttendanceService — check-out', () => {
  let service: AttendanceService;
  let prisma: Record<string, any>;
  let tx: Record<string, any>;
  let time: TimeService;

  const plan = {
    id: 'wp-1',
    startTime: new Date(Date.UTC(1970, 0, 1, 9, 0)),
    endTime: new Date(Date.UTC(1970, 0, 1, 17, 0)),
    gracePeriodMinutes: 15,
    workingDays: ['sunday', 'monday'],
  };

  beforeEach(() => {
    tx = {
      attendance: {
        findFirst: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn(),
      },
      workPlan: { findUnique: jest.fn().mockResolvedValue(plan) },
    };
    prisma = {
      $transaction: jest.fn(async (cb: (t: unknown) => unknown) => cb(tx)),
    };
    const config = { get: jest.fn().mockReturnValue('UTC') } as unknown as ConfigService;
    time = new TimeService(config);
    const hoursCalc = new WorkingHoursCalculatorService(time);

    service = new AttendanceService(
      prisma as never,
      time,
      { getUrl: jest.fn() } as never,
      { resolveForEmployee: jest.fn() } as never,
      { calculate: jest.fn() } as never,
      hoursCalc,
      { compute: jest.fn() } as never,
      { generate: () => 'generated-id' } as never,
    );

    // Stable "now" for deterministic math
    jest
      .spyOn(time, 'now')
      .mockReturnValue(
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('dayjs').tz('2026-04-20 17:00', 'YYYY-MM-DD HH:mm', 'UTC'),
      );
  });

  it('throws BadRequestException when no open row for today', async () => {
    tx.attendance.findFirst.mockResolvedValue(null);
    await expect(service.checkOut('emp-1')).rejects.toThrow(BadRequestException);
    await expect(service.checkOut('emp-1')).rejects.toThrow('Not checked in today');
    expect(tx.attendance.updateMany).not.toHaveBeenCalled();
  });

  it('computes working_hours and clamps missing_hours when overtime', async () => {
    tx.attendance.findFirst.mockResolvedValue({
      id: 'att-1',
      workPlanId: 'wp-1',
      checkInTime: new Date('2026-04-20T08:00:00Z'), // 9h worked vs 8h expected → overtime
      checkOutTime: null,
    });
    tx.attendance.findUniqueOrThrow.mockResolvedValue({
      id: 'att-1',
      checkInTime: new Date('2026-04-20T08:00:00Z'),
      checkOutTime: new Date('2026-04-20T17:00:00Z'),
      workingHours: 9,
      missingHours: 0,
      lateMinutes: 0,
    });

    const res = await service.checkOut('emp-1');

    expect(tx.attendance.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          employeeId: 'emp-1',
          checkOutTime: null,
        }),
        data: expect.objectContaining({
          workingHours: 9,
          missingHours: 0,
        }),
      }),
    );
    expect(res.working_hours).toBe(9);
    expect(res.missing_hours).toBe(0);
  });

  it('throws BadRequestException when updateMany.count === 0 (TOCTOU-safe)', async () => {
    // Simulate a concurrent check-out that closed the row between findFirst and updateMany.
    tx.attendance.findFirst.mockResolvedValue({
      id: 'att-1',
      workPlanId: 'wp-1',
      checkInTime: new Date('2026-04-20T09:00:00Z'),
      checkOutTime: null,
    });
    tx.attendance.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.checkOut('emp-1')).rejects.toThrow('Not checked in today');
    expect(tx.attendance.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it('overnight shift: check-in 22:00 prior day → check-out 06:00 = 8h working', async () => {
    // Override now() to 06:00 next day
    jest
      .spyOn(time, 'now')
      .mockReturnValue(
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('dayjs').tz('2026-04-21 06:00', 'YYYY-MM-DD HH:mm', 'UTC'),
      );
    const overnightPlan = { ...plan, startTime: new Date(Date.UTC(1970, 0, 1, 22, 0)), endTime: new Date(Date.UTC(1970, 0, 1, 6, 0)) };
    tx.workPlan.findUnique.mockResolvedValue(overnightPlan);
    tx.attendance.findFirst.mockResolvedValue({
      id: 'att-2',
      workPlanId: 'wp-1',
      checkInTime: new Date('2026-04-20T22:00:00Z'),
      checkOutTime: null,
    });
    let capturedWorking: number | undefined;
    let capturedMissing: number | undefined;
    tx.attendance.updateMany.mockImplementation(async ({ data }: { data: any }) => {
      capturedWorking = data.workingHours;
      capturedMissing = data.missingHours;
      return { count: 1 };
    });
    tx.attendance.findUniqueOrThrow.mockImplementation(async () => ({
      id: 'att-2',
      checkInTime: new Date('2026-04-20T22:00:00Z'),
      checkOutTime: new Date('2026-04-21T06:00:00Z'),
      workingHours: capturedWorking,
      missingHours: capturedMissing,
      lateMinutes: 0,
    }));

    const res = await service.checkOut('emp-1');
    expect(res.working_hours).toBe(8);
    expect(res.missing_hours).toBe(0);
  });

  it('wraps in transaction', async () => {
    tx.attendance.findFirst.mockResolvedValue(null);
    await expect(service.checkOut('emp-1')).rejects.toThrow();
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});
