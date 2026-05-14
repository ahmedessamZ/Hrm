import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AttendanceService } from '../attendance.service';
import { TimeService } from '../../common/time/time.service';
import { ConfigService } from '@nestjs/config';
import { WorkingHoursCalculatorService } from '../services/working-hours-calculator.service';

describe('AttendanceService — admin + audit', () => {
  let service: AttendanceService;
  let prisma: Record<string, any>;
  let tx: Record<string, any>;
  let time: TimeService;

  const baseRow = {
    id: 'att-1',
    employeeId: 'emp-1',
    workPlanId: 'wp-1',
    date: new Date('2026-04-19'),
    checkInTime: new Date('2026-04-19T09:00:00Z'),
    checkOutTime: new Date('2026-04-19T17:00:00Z'),
    workingHours: new Prisma.Decimal(8),
    missingHours: new Prisma.Decimal(0),
    lateMinutes: 0,
    isManual: false,
    notes: null,
    createdAt: new Date('2026-04-19T09:00:00Z'),
    updatedAt: new Date('2026-04-19T17:00:00Z'),
  };

  const rowWithRefs = {
    ...baseRow,
    employee: {
      id: 'emp-1',
      name: 'Ahmed',
      employeeId: 'EMP-0001',
      department: { id: 'd-1', name: 'Engineering' },
    },
  };

  beforeEach(() => {
    tx = {
      attendance: {
        create: jest.fn().mockResolvedValue(baseRow),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn().mockResolvedValue(rowWithRefs),
        update: jest.fn().mockResolvedValue(baseRow),
        delete: jest.fn().mockResolvedValue(baseRow),
      },
      attendanceAudit: { create: jest.fn().mockResolvedValue({}) },
      workPlan: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'wp-1',
          startTime: new Date(Date.UTC(1970, 0, 1, 9, 0)),
          endTime: new Date(Date.UTC(1970, 0, 1, 17, 0)),
        }),
      },
    };
    prisma = {
      $transaction: jest.fn(async (arg: unknown) => {
        if (typeof arg === 'function') {
          return (arg as (t: unknown) => unknown)(tx);
        }
        return Promise.all(arg as unknown[]);
      }),
      attendance: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      employee: { count: jest.fn().mockResolvedValue(0) },
    };

    const config = { get: jest.fn().mockReturnValue('UTC') } as unknown as ConfigService;
    time = new TimeService(config);
    const hoursCalc = new WorkingHoursCalculatorService(time);

    service = new AttendanceService(
      prisma as never,
      time,
      { getUrl: jest.fn() } as never,
      {
        resolveForEmployee: jest.fn().mockResolvedValue({
          id: 'wp-1',
          startTime: new Date(Date.UTC(1970, 0, 1, 9, 0)),
          endTime: new Date(Date.UTC(1970, 0, 1, 17, 0)),
          gracePeriodMinutes: 15,
          workingDays: ['sunday', 'monday'],
        }),
      } as never,
      { calculate: jest.fn().mockReturnValue(0) } as never,
      hoursCalc,
      { compute: jest.fn() } as never,
      { generate: () => 'generated-id' } as never,
    );
  });

  describe('createManual', () => {
    it('writes one audit row with action=create and no before_json', async () => {
      await service.createManual('admin-1', {
        employee_id: 'emp-1',
        date: '2026-04-19',
        check_in_time: '09:00',
        check_out_time: '17:00',
      });

      expect(tx.attendanceAudit.create).toHaveBeenCalledTimes(1);
      const audit = tx.attendanceAudit.create.mock.calls[0][0].data;
      expect(audit.action).toBe('create');
      expect(audit.actorAdminId).toBe('admin-1');
      expect(audit.beforeJson).toBe(Prisma.DbNull);
      expect(audit.afterJson).toBeDefined();
    });

    it('creates with isManual = true', async () => {
      await service.createManual('admin-1', {
        employee_id: 'emp-1',
        date: '2026-04-19',
        check_in_time: '09:00',
      });
      expect(tx.attendance.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ isManual: true }),
        }),
      );
    });

    it('respects explicit late_minutes override', async () => {
      await service.createManual('admin-1', {
        employee_id: 'emp-1',
        date: '2026-04-19',
        check_in_time: '09:30',
        late_minutes: 12,
      });
      expect(tx.attendance.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ lateMinutes: 12 }),
        }),
      );
    });

    it('throws ConflictException on P2002 (duplicate employee+date)', async () => {
      tx.attendance.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'x',
        } as never),
      );
      await expect(
        service.createManual('admin-1', {
          employee_id: 'emp-1',
          date: '2026-04-19',
          check_in_time: '09:00',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('is wrapped in prisma.$transaction', async () => {
      await service.createManual('admin-1', {
        employee_id: 'emp-1',
        date: '2026-04-19',
        check_in_time: '09:00',
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('updateRecord', () => {
    it('writes one audit row with action=update and populated before/after', async () => {
      tx.attendance.findUnique.mockResolvedValue(baseRow);

      await service.updateRecord('admin-1', 'att-1', { notes: 'corrected' });

      expect(tx.attendanceAudit.create).toHaveBeenCalledTimes(1);
      const audit = tx.attendanceAudit.create.mock.calls[0][0].data;
      expect(audit.action).toBe('update');
      expect(audit.beforeJson).toBeDefined();
      expect(audit.afterJson).toBeDefined();
    });

    it('throws NotFoundException when row missing', async () => {
      tx.attendance.findUnique.mockResolvedValue(null);
      await expect(
        service.updateRecord('admin-1', 'missing', { notes: 'x' }),
      ).rejects.toThrow(NotFoundException);
      expect(tx.attendanceAudit.create).not.toHaveBeenCalled();
    });
  });

  describe('deleteRecord', () => {
    it('writes audit BEFORE the delete call', async () => {
      tx.attendance.findUnique.mockResolvedValue(baseRow);
      const callOrder: string[] = [];
      tx.attendanceAudit.create.mockImplementation(() => {
        callOrder.push('audit');
        return Promise.resolve({});
      });
      tx.attendance.delete.mockImplementation(() => {
        callOrder.push('delete');
        return Promise.resolve(baseRow);
      });

      await service.deleteRecord('admin-1', 'att-1');
      expect(callOrder).toEqual(['audit', 'delete']);
    });

    it('audit row has action=delete, populated before_json, null after_json', async () => {
      tx.attendance.findUnique.mockResolvedValue(baseRow);
      await service.deleteRecord('admin-1', 'att-1');
      const audit = tx.attendanceAudit.create.mock.calls[0][0].data;
      expect(audit.action).toBe('delete');
      expect(audit.beforeJson).toBeDefined();
      expect(audit.afterJson).toBe(Prisma.DbNull);
    });

    it('throws NotFoundException when row missing', async () => {
      tx.attendance.findUnique.mockResolvedValue(null);
      await expect(service.deleteRecord('admin-1', 'missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('employee self-service does NOT audit', () => {
    it('checkIn writes zero audit rows', async () => {
      tx.attendance.create.mockResolvedValue({
        id: 'att-1',
        checkInTime: new Date('2026-04-20T09:00:00Z'),
        lateMinutes: 0,
      });
      await service.checkIn('emp-1');
      expect(tx.attendanceAudit.create).not.toHaveBeenCalled();
    });

    it('checkOut writes zero audit rows', async () => {
      tx.attendance.findFirst = jest.fn().mockResolvedValue({
        id: 'att-1',
        workPlanId: 'wp-1',
        checkInTime: new Date('2026-04-20T09:00:00Z'),
        checkOutTime: null,
      });
      tx.attendance.updateMany = jest.fn().mockResolvedValue({ count: 1 });
      tx.attendance.findUniqueOrThrow = jest.fn().mockResolvedValue({
        id: 'att-1',
        checkInTime: new Date('2026-04-20T09:00:00Z'),
        checkOutTime: new Date('2026-04-20T17:00:00Z'),
        workingHours: new Prisma.Decimal(8),
        missingHours: new Prisma.Decimal(0),
        lateMinutes: 0,
      });

      await service.checkOut('emp-1');
      expect(tx.attendanceAudit.create).not.toHaveBeenCalled();
    });
  });

  describe('listForEmployee', () => {
    it('filters by employeeId and month range, never returns other employees', async () => {
      await service.listForEmployee('emp-1', { month: '2026-04', page: 1, per_page: 31 });
      expect(prisma.attendance.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            employeeId: 'emp-1',
            date: expect.objectContaining({ gte: expect.any(Date), lte: expect.any(Date) }),
          }),
        }),
      );
    });
  });

  describe('listForAdmin', () => {
    it('applies is_late=true filter', async () => {
      await service.listForAdmin({
        is_late: true,
        page: 1,
        per_page: 15,
        sort_by: 'date',
        sort_order: 'desc',
      });
      expect(prisma.attendance.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ lateMinutes: { gt: 0 } }),
        }),
      );
    });

    it('applies department_id via employee relational filter', async () => {
      await service.listForAdmin({
        department_id: 'd-1',
        page: 1,
        per_page: 15,
        sort_by: 'date',
        sort_order: 'desc',
      });
      expect(prisma.attendance.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ employee: { departmentId: 'd-1' } }),
        }),
      );
    });
  });

  describe('todayStats', () => {
    it('returns zeroed stats when no data', async () => {
      const result = await service.todayStats();
      expect(result).toMatchObject({
        checked_in_today: 0,
        total_active_employees: 0,
        absent_today: 0,
        average_hours_today: 0,
        late_today: 0,
      });
    });

    it('absent_today clamps to 0 when checked_in exceeds total_active (defensive)', async () => {
      prisma.$transaction = jest.fn().mockResolvedValue([10, 5, []]);
      const result = await service.todayStats();
      expect(result.absent_today).toBe(0);
    });
  });
});
