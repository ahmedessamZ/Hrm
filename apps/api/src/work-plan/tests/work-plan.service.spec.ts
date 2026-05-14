import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { WorkPlanService } from '../work-plan.service';
import { TimeService } from '../../common/time/time.service';
import { ConfigService } from '@nestjs/config';

describe('WorkPlanService', () => {
  let service: WorkPlanService;
  let prisma: Record<string, any>;
  let tx: Record<string, any>;

  const basePlan = {
    id: 'wp-1',
    name: 'Standard Shift',
    startTime: new Date(Date.UTC(1970, 0, 1, 9, 0)),
    endTime: new Date(Date.UTC(1970, 0, 1, 17, 0)),
    workingDays: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday'],
    gracePeriodMinutes: 15,
    permissionMinutes: 0,
    isDefault: false,
    isActive: true,
    createdAt: new Date('2026-04-20T00:00:00Z'),
    updatedAt: new Date('2026-04-20T00:00:00Z'),
  };

  beforeEach(() => {
    tx = {
      workPlan: {
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          ...basePlan,
          _count: { employeeWorkPlans: 0 },
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest.fn().mockResolvedValue(basePlan),
        update: jest.fn().mockResolvedValue(basePlan),
        delete: jest.fn().mockResolvedValue(basePlan),
      },
      employeeWorkPlan: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
        create: jest.fn(),
      },
      employee: { findMany: jest.fn().mockResolvedValue([{ id: 'emp-1' }]) },
    };
    prisma = {
      $transaction: jest.fn(async (cb: unknown) => {
        if (typeof cb === 'function') return (cb as (t: unknown) => unknown)(tx);
        return Promise.all(cb as unknown[]);
      }),
      workPlan: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
      },
    };

    const config = { get: jest.fn().mockReturnValue('UTC') } as unknown as ConfigService;
    const time = new TimeService(config);
    service = new WorkPlanService(prisma as never, time, { generate: () => 'generated-id' } as never);
  });

  describe('create', () => {
    it('when is_default=true, unsets previous default', async () => {
      await service.create({
        name: 'New',
        start_time: '09:00',
        end_time: '17:00',
        working_days: ['monday'],
        grace_period_minutes: 0,
        permission_minutes: 0,
        is_default: true,
        is_active: true,
      });

      expect(tx.workPlan.updateMany).toHaveBeenCalledWith({
        where: { isDefault: true },
        data: { isDefault: false },
      });
      expect(tx.workPlan.create).toHaveBeenCalled();
    });

    it('when is_default=false, does not unset any default', async () => {
      await service.create({
        name: 'New',
        start_time: '09:00',
        end_time: '17:00',
        working_days: ['monday'],
        grace_period_minutes: 0,
        permission_minutes: 0,
        is_default: false,
        is_active: true,
      });
      expect(tx.workPlan.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('flipping is_default to true unsets previous default', async () => {
      tx.workPlan.findUnique.mockResolvedValue({ ...basePlan, isDefault: false });
      await service.update('wp-1', { is_default: true });
      expect(tx.workPlan.updateMany).toHaveBeenCalledWith({
        where: { isDefault: true, id: { not: 'wp-1' } },
        data: { isDefault: false },
      });
    });

    it('setting is_default=true when already default does NOT re-run updateMany', async () => {
      tx.workPlan.findUnique.mockResolvedValue({ ...basePlan, isDefault: true });
      await service.update('wp-1', { is_default: true });
      expect(tx.workPlan.updateMany).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when plan missing', async () => {
      tx.workPlan.findUnique.mockResolvedValue(null);
      await expect(service.update('missing', { name: 'X' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('throws ConflictException when plan has current active assignments', async () => {
      tx.workPlan.findUnique.mockResolvedValue(basePlan);
      tx.employeeWorkPlan.count.mockResolvedValue(3);
      await expect(service.remove('wp-1')).rejects.toThrow(ConflictException);
      expect(tx.workPlan.delete).not.toHaveBeenCalled();
    });

    it('deletes when no current assignments', async () => {
      tx.workPlan.findUnique.mockResolvedValue(basePlan);
      tx.employeeWorkPlan.count.mockResolvedValue(0);
      const result = await service.remove('wp-1');
      expect(tx.workPlan.delete).toHaveBeenCalledWith({ where: { id: 'wp-1' } });
      expect(result).toEqual({ id: 'wp-1' });
    });

    it('throws NotFoundException when plan missing', async () => {
      tx.workPlan.findUnique.mockResolvedValue(null);
      await expect(service.remove('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('assignEmployees', () => {
    it('ends overlapping rows by setting effective_to = from - 1 day', async () => {
      tx.workPlan.findUnique.mockResolvedValue(basePlan);
      tx.employeeWorkPlan.findMany.mockResolvedValue([
        {
          id: 'ewp-old',
          employeeId: 'emp-1',
          workPlanId: 'other',
          effectiveFrom: new Date('2026-01-01'),
          effectiveTo: null,
        },
      ]);

      const result = await service.assignEmployees('wp-1', {
        employee_ids: ['emp-1'],
        effective_from: '2026-04-20',
        effective_to: null,
      });

      expect(tx.employeeWorkPlan.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'ewp-old' },
          data: { effectiveTo: new Date(new Date('2026-04-20').getTime() - 86400000) },
        }),
      );
      expect(tx.employeeWorkPlan.create).toHaveBeenCalled();
      expect(result).toEqual({ assigned_count: 1, ended_count: 1 });
    });

    it('rejects BadRequestException when an existing assignment starts AFTER the new effective_from', async () => {
      tx.workPlan.findUnique.mockResolvedValue(basePlan);
      tx.employeeWorkPlan.findMany.mockResolvedValue([
        {
          id: 'ewp-future',
          employeeId: 'emp-1',
          workPlanId: 'other',
          effectiveFrom: new Date('2026-05-15'),
          effectiveTo: null,
        },
      ]);

      await expect(
        service.assignEmployees('wp-1', {
          employee_ids: ['emp-1'],
          effective_from: '2026-04-20',
          effective_to: null,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException when work plan missing', async () => {
      tx.workPlan.findUnique.mockResolvedValue(null);
      await expect(
        service.assignEmployees('missing', {
          employee_ids: ['emp-1'],
          effective_from: '2026-04-20',
          effective_to: null,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException when any employee id is invalid', async () => {
      tx.workPlan.findUnique.mockResolvedValue(basePlan);
      tx.employee.findMany.mockResolvedValue([{ id: 'emp-1' }]); // only 1 of 2 found
      await expect(
        service.assignEmployees('wp-1', {
          employee_ids: ['emp-1', 'emp-missing'],
          effective_from: '2026-04-20',
          effective_to: null,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
