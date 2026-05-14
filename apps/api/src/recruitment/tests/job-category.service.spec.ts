import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { JobCategoryService } from '../services/job-category.service';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';

const mockPrisma = {
  jobCategory: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  jobOpening: {
    count: jest.fn(),
  },
};

describe('JobCategoryService', () => {
  let service: JobCategoryService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobCategoryService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: IdGeneratorService, useValue: { generate: () => 'generated-id' } },
      ],
    }).compile();

    service = module.get<JobCategoryService>(JobCategoryService);
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('throws 409 on P2002 unique constraint violation', async () => {
      const prismaError = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '5.0.0',
      });
      mockPrisma.jobCategory.create.mockRejectedValue(prismaError);

      await expect(
        service.create({ name: 'Engineering', is_active: true }),
      ).rejects.toThrow(ConflictException);
    });

    it('creates category successfully', async () => {
      const created = { id: 'cat-id', name: 'Engineering', _count: { jobOpenings: 0 } };
      mockPrisma.jobCategory.create.mockResolvedValue(created);

      const result = await service.create({ name: 'Engineering', is_active: true });
      expect(result).toEqual(created);
    });
  });

  describe('delete', () => {
    it('throws 409 when category has active job openings', async () => {
      mockPrisma.jobCategory.findUnique.mockResolvedValue({
        id: 'cat-id',
        name: 'Engineering',
        _count: { jobOpenings: 2 },
      });
      mockPrisma.jobOpening.count.mockResolvedValue(2);

      await expect(service.delete('cat-id')).rejects.toThrow(ConflictException);
    });

    it('throws 404 when category does not exist', async () => {
      mockPrisma.jobCategory.findUnique.mockResolvedValue(null);

      await expect(service.delete('missing-id')).rejects.toThrow(NotFoundException);
    });

    it('deletes successfully when no active job openings', async () => {
      mockPrisma.jobCategory.findUnique.mockResolvedValue({
        id: 'cat-id',
        _count: { jobOpenings: 0 },
      });
      mockPrisma.jobOpening.count.mockResolvedValue(0);
      mockPrisma.jobCategory.delete.mockResolvedValue({ id: 'cat-id' });

      await expect(service.delete('cat-id')).resolves.toBeDefined();
    });
  });
});
