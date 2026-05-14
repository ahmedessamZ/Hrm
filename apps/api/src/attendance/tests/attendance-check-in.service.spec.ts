import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AttendanceService } from '../attendance.service';
import { TimeService } from '../../common/time/time.service';
import { ConfigService } from '@nestjs/config';
import { WorkingHoursCalculatorService } from '../services/working-hours-calculator.service';

describe('AttendanceService — check-in', () => {
  let service: AttendanceService;
  let prisma: Record<string, any>;
  let tx: Record<string, any>;
  let resolver: { resolveForEmployee: jest.Mock };
  let lateCalc: { calculate: jest.Mock };
  let time: TimeService;

  const plan = {
    id: 'wp-1',
    startTime: new Date(Date.UTC(1970, 0, 1, 9, 0)),
    endTime: new Date(Date.UTC(1970, 0, 1, 17, 0)),
    gracePeriodMinutes: 15,
    workingDays: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday'],
  };

  beforeEach(() => {
    tx = {
      attendance: { create: jest.fn() },
    };
    prisma = {
      $transaction: jest.fn(async (cb: (t: unknown) => unknown) => cb(tx)),
    };
    const config = { get: jest.fn().mockReturnValue('UTC') } as unknown as ConfigService;
    time = new TimeService(config);
    const hoursCalc = new WorkingHoursCalculatorService(time);
    resolver = { resolveForEmployee: jest.fn().mockResolvedValue(plan) };
    lateCalc = { calculate: jest.fn().mockReturnValue(0) };

    service = new AttendanceService(
      prisma as never,
      time,
      { getUrl: jest.fn() } as never,
      resolver as never,
      lateCalc as never,
      hoursCalc,
      { compute: jest.fn() } as never,
      { generate: () => 'generated-id' } as never,
    );
  });

  it('creates the attendance row using resolved work plan and late calc', async () => {
    tx.attendance.create.mockResolvedValue({
      id: 'att-1',
      checkInTime: new Date('2026-04-20T09:00:00Z'),
      lateMinutes: 0,
    });

    const res = await service.checkIn('emp-1');

    expect(resolver.resolveForEmployee).toHaveBeenCalledWith('emp-1', expect.anything(), tx);
    expect(lateCalc.calculate).toHaveBeenCalledWith(expect.anything(), plan);
    expect(tx.attendance.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeId: 'emp-1',
          workPlanId: 'wp-1',
          isManual: false,
          lateMinutes: 0,
        }),
      }),
    );
    expect(res).toMatchObject({ attendance_id: 'att-1', late_minutes: 0, is_late: false });
  });

  it('throws BadRequestException on Prisma P2002 (duplicate for today)', async () => {
    const dupError = new Prisma.PrismaClientKnownRequestError('dup', {
      code: 'P2002',
      clientVersion: 'x',
    } as never);
    tx.attendance.create.mockRejectedValue(dupError);

    await expect(service.checkIn('emp-1')).rejects.toThrow(BadRequestException);
    await expect(service.checkIn('emp-1')).rejects.toMatchObject({
      response: { messageKey: 'attendance.already_checked_in' },
    });
  });

  it('propagates resolver error when no work plan exists', async () => {
    resolver.resolveForEmployee.mockRejectedValue(
      new BadRequestException('No work plan assigned'),
    );

    await expect(service.checkIn('emp-1')).rejects.toThrow('No work plan assigned');
    expect(tx.attendance.create).not.toHaveBeenCalled();
  });

  it('stores the late_minutes returned by LateCalculatorService', async () => {
    lateCalc.calculate.mockReturnValue(12);
    tx.attendance.create.mockResolvedValue({
      id: 'att-1',
      checkInTime: new Date('2026-04-20T09:12:00Z'),
      lateMinutes: 12,
    });

    const res = await service.checkIn('emp-1');
    expect(tx.attendance.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ lateMinutes: 12 }) }),
    );
    expect(res.late_minutes).toBe(12);
    expect(res.is_late).toBe(true);
  });

  it('does NOT check work_plan.working_days at check-in (off-day allowed)', async () => {
    // Regardless of what day it is today, service does not branch on working_days.
    tx.attendance.create.mockResolvedValue({
      id: 'att-1',
      checkInTime: new Date('2026-04-20T09:00:00Z'),
      lateMinutes: 0,
    });
    await service.checkIn('emp-1');
    expect(tx.attendance.create).toHaveBeenCalled();
  });

  it('wraps the operation in a transaction', async () => {
    tx.attendance.create.mockResolvedValue({
      id: 'att-1',
      checkInTime: new Date('2026-04-20T09:00:00Z'),
      lateMinutes: 0,
    });
    await service.checkIn('emp-1');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});
