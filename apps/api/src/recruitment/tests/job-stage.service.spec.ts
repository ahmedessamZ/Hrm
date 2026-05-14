import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { JobStageService } from '../services/job-stage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';

const mockPrisma = {
  jobStage: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
  },
  $transaction: jest.fn(),
};

describe('JobStageService', () => {
  let service: JobStageService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobStageService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: IdGeneratorService, useValue: { generate: () => 'generated-id' } },
      ],
    }).compile();

    service = module.get<JobStageService>(JobStageService);
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('unsets previous default when is_default=true', async () => {
      const created = { id: 'new-id', isDefault: true, _count: { applications: 0 } };
      mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(mockPrisma));
      mockPrisma.jobStage.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.jobStage.create.mockResolvedValue(created);

      await service.create({ name: 'Test', order: 7, is_default: true });

      expect(mockPrisma.jobStage.updateMany).toHaveBeenCalledWith({
        where: { isDefault: true },
        data: { isDefault: false },
      });
      expect(mockPrisma.jobStage.create).toHaveBeenCalled();
    });

    it('does not call updateMany when is_default is not set', async () => {
      const created = { id: 'new-id', isDefault: false, _count: { applications: 0 } };
      mockPrisma.jobStage.create.mockResolvedValue(created);

      await service.create({ name: 'Test', order: 7 });

      expect(mockPrisma.jobStage.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('throws 409 when stage is the default', async () => {
      mockPrisma.jobStage.findUnique.mockResolvedValue({
        id: 'stage-id',
        isDefault: true,
        _count: { applications: 0 },
      });

      await expect(service.delete('stage-id')).rejects.toThrow(ConflictException);
    });

    it('throws 409 when stage has applications', async () => {
      mockPrisma.jobStage.findUnique.mockResolvedValue({
        id: 'stage-id',
        isDefault: false,
        _count: { applications: 3 },
      });

      await expect(service.delete('stage-id')).rejects.toThrow(ConflictException);
    });

    it('throws 404 when stage does not exist', async () => {
      mockPrisma.jobStage.findUnique.mockResolvedValue(null);

      await expect(service.delete('missing-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update with order change', () => {
    it('wraps shift + update in a single transaction', async () => {
      const existing = {
        id: 'stage-id',
        order: 2,
        isDefault: false,
        _count: { applications: 0 },
      };
      mockPrisma.jobStage.findUnique.mockResolvedValue(existing);
      mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(mockPrisma));
      mockPrisma.jobStage.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.jobStage.update.mockResolvedValue({ ...existing, order: 4 });

      await service.update('stage-id', { order: 4 });

      expect(mockPrisma.$transaction).toHaveBeenCalled();
      expect(mockPrisma.jobStage.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { order: { decrement: 1 } } }),
      );
      expect(mockPrisma.jobStage.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'stage-id' } }),
      );
    });
  });
});
