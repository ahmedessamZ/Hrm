import { ConflictException, NotFoundException } from '@nestjs/common';
import { VacationTypeService } from '../vacation-type.service';
import { VacationTypeSerializer } from '../serializers/vacation-type.serializer';

const mockPrisma: any = {
  vacationType: {
    findMany: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  request: {
    count: jest.fn(),
  },
};

const mockVt = {
  id: 'vt-1',
  name: 'Annual Leave',
  balance: 21,
  maxDaysPerMonth: 7,
  maxDaysPerWeek: 5,
  unlockAfterMonths: 3,
  noticeDays: 3,
  isPaid: true,
  requiresManagerApproval: false,
  requiresHrApproval: true,
  isActive: true,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
};

function makeService() {
  return new VacationTypeService(mockPrisma, new VacationTypeSerializer(), { generate: () => 'generated-id' } as never);
}

describe('VacationTypeService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('list', () => {
    it('returns paginated results', async () => {
      mockPrisma.vacationType.findMany.mockResolvedValue([mockVt]);
      mockPrisma.vacationType.count.mockResolvedValue(1);

      const result = await makeService().list({ page: 1, per_page: 15 });
      expect(result.meta.total).toBe(1);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].name).toBe('Annual Leave');
    });
  });

  describe('create', () => {
    it('throws ConflictException if name already exists', async () => {
      mockPrisma.vacationType.findUnique.mockResolvedValue(mockVt);
      await expect(
        makeService().create({
          name: 'Annual Leave',
          balance: 21,
          unlock_after_months: 0,
          notice_days: 0,
          is_paid: true,
          requires_manager_approval: false,
          requires_hr_approval: true,
          is_active: true,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('creates a vacation type when name is unique', async () => {
      mockPrisma.vacationType.findUnique.mockResolvedValue(null);
      mockPrisma.vacationType.create.mockResolvedValue(mockVt);

      const result = await makeService().create({
        name: 'Annual Leave',
        balance: 21,
        unlock_after_months: 0,
        notice_days: 0,
        is_paid: true,
        requires_manager_approval: false,
        requires_hr_approval: true,
        is_active: true,
      });
      expect(result.id).toBe('vt-1');
    });
  });

  describe('update', () => {
    it('throws NotFoundException for unknown id', async () => {
      mockPrisma.vacationType.findUnique.mockResolvedValue(null);
      await expect(makeService().update('unknown', { name: 'X' })).rejects.toThrow(NotFoundException);
    });

    it('throws ConflictException if updated name conflicts with another record', async () => {
      mockPrisma.vacationType.findUnique
        .mockResolvedValueOnce(mockVt)
        .mockResolvedValueOnce({ id: 'other-vt', name: 'Other' });
      await expect(makeService().update('vt-1', { name: 'Other' })).rejects.toThrow(ConflictException);
    });
  });

  describe('delete', () => {
    it('throws NotFoundException for unknown id', async () => {
      mockPrisma.vacationType.findUnique.mockResolvedValue(null);
      await expect(makeService().delete('unknown')).rejects.toThrow(NotFoundException);
    });

    it('throws ConflictException if pending requests exist', async () => {
      mockPrisma.vacationType.findUnique.mockResolvedValue(mockVt);
      mockPrisma.request.count.mockResolvedValue(2);
      await expect(makeService().delete('vt-1')).rejects.toThrow(ConflictException);
    });

    it('throws ConflictException if escalated requests exist', async () => {
      mockPrisma.vacationType.findUnique.mockResolvedValue(mockVt);
      mockPrisma.request.count.mockResolvedValue(1);
      await expect(makeService().delete('vt-1')).rejects.toThrow(ConflictException);
    });

    it('deletes when no pending/escalated requests', async () => {
      mockPrisma.vacationType.findUnique.mockResolvedValue(mockVt);
      mockPrisma.request.count.mockResolvedValue(0);
      mockPrisma.vacationType.delete.mockResolvedValue(mockVt);
      await expect(makeService().delete('vt-1')).resolves.toBeUndefined();
    });
  });
});
