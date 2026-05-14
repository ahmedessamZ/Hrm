import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { AttendanceTypeService } from '../attendance-type.service';
import { AttendanceTypeSerializer } from '../serializers/attendance-type.serializer';

const mockPrisma = {
  attendanceType: {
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

const mockAt = {
  id: 'at-1',
  name: 'Permission',
  description: null,
  hasLimit: true,
  maxHoursPerMonth: 8,
  maxRequestsPerMonth: 4,
  maxHoursPerRequest: 3,
  requiresApproval: false,
  isActive: true,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
};

function makeService() {
  return new AttendanceTypeService(mockPrisma as any, new AttendanceTypeSerializer(), { generate: () => 'generated-id' } as never);
}

describe('AttendanceTypeService', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('create', () => {
    it('throws ConflictException if name exists', async () => {
      mockPrisma.attendanceType.findUnique.mockResolvedValue(mockAt);
      await expect(
        makeService().create({ name: 'Permission', has_limit: false, requires_approval: false, is_active: true }),
      ).rejects.toThrow(ConflictException);
    });

    it('throws UnprocessableEntityException when has_limit=true but no limits set', async () => {
      mockPrisma.attendanceType.findUnique.mockResolvedValue(null);
      await expect(
        makeService().create({ name: 'New', has_limit: true, requires_approval: false, is_active: true }),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('creates when name is unique and limits are valid', async () => {
      mockPrisma.attendanceType.findUnique.mockResolvedValue(null);
      mockPrisma.attendanceType.create.mockResolvedValue(mockAt);
      const result = await makeService().create({
        name: 'Permission',
        has_limit: true,
        max_hours_per_month: 8,
        requires_approval: false,
        is_active: true,
      });
      expect(result.id).toBe('at-1');
    });
  });

  describe('update', () => {
    it('throws NotFoundException for unknown id', async () => {
      mockPrisma.attendanceType.findUnique.mockResolvedValue(null);
      await expect(makeService().update('unknown', { name: 'X' })).rejects.toThrow(NotFoundException);
    });

    it('throws ConflictException on name conflict', async () => {
      mockPrisma.attendanceType.findUnique
        .mockResolvedValueOnce(mockAt)
        .mockResolvedValueOnce({ id: 'at-other', name: 'Other' });
      await expect(makeService().update('at-1', { name: 'Other' })).rejects.toThrow(ConflictException);
    });
  });

  describe('delete', () => {
    it('throws NotFoundException for unknown id', async () => {
      mockPrisma.attendanceType.findUnique.mockResolvedValue(null);
      await expect(makeService().delete('unknown')).rejects.toThrow(NotFoundException);
    });

    it('throws ConflictException when pending requests exist', async () => {
      mockPrisma.attendanceType.findUnique.mockResolvedValue(mockAt);
      mockPrisma.request.count.mockResolvedValue(1);
      await expect(makeService().delete('at-1')).rejects.toThrow(ConflictException);
    });

    it('deletes when no pending/escalated requests', async () => {
      mockPrisma.attendanceType.findUnique.mockResolvedValue(mockAt);
      mockPrisma.request.count.mockResolvedValue(0);
      mockPrisma.attendanceType.delete.mockResolvedValue(mockAt);
      await expect(makeService().delete('at-1')).resolves.toBeUndefined();
    });
  });
});
