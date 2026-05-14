import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { JobOpeningService } from '../services/job-opening.service';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';

const mockPrisma = {
  jobOpening: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  department: { findFirst: jest.fn() },
  position: { findFirst: jest.fn() },
  jobCategory: { findUnique: jest.fn() },
  jobCustomQuestion: {
    createMany: jest.fn(),
    deleteMany: jest.fn(),
  },
  $transaction: jest.fn(),
};

const baseJob = {
  id: 'job-id',
  title: 'Senior Backend Developer',
  slug: 'senior-backend-developer',
  status: 'draft',
  departmentId: 'dept-id',
  positionId: 'pos-id',
  department: { id: 'dept-id', name: 'Engineering' },
  position: { id: 'pos-id', name: 'Backend Developer' },
  category: null,
  creator: { id: 'admin-id', name: 'Admin' },
  customQuestions: [],
  _count: { applications: 0 },
  deletedAt: null,
};

describe('JobOpeningService', () => {
  let service: JobOpeningService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobOpeningService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: IdGeneratorService, useValue: { generate: () => 'generated-id' } },
      ],
    }).compile();

    service = module.get<JobOpeningService>(JobOpeningService);
    jest.clearAllMocks();
  });

  describe('generateSlug', () => {
    it('returns base slug when unique', async () => {
      mockPrisma.jobOpening.findMany.mockResolvedValue([]);
      const slug = await service.generateSlug('Senior Backend Developer');
      expect(slug).toBe('senior-backend-developer');
    });

    it('returns -2 suffix on first collision', async () => {
      mockPrisma.jobOpening.findMany.mockResolvedValue([
        { slug: 'senior-backend-developer' },
      ]);
      const slug = await service.generateSlug('Senior Backend Developer');
      expect(slug).toBe('senior-backend-developer-2');
    });

    it('returns -3 suffix on two existing collisions', async () => {
      mockPrisma.jobOpening.findMany.mockResolvedValue([
        { slug: 'senior-backend-developer' },
        { slug: 'senior-backend-developer-2' },
      ]);
      const slug = await service.generateSlug('Senior Backend Developer');
      expect(slug).toBe('senior-backend-developer-3');
    });
  });

  describe('update — job status state machine', () => {
    it('throws BadRequestException for archived→open transition', async () => {
      mockPrisma.jobOpening.findFirst.mockResolvedValue({ ...baseJob, status: 'archived' });

      await expect(service.update('job-id', { status: 'open' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws BadRequestException for draft→archived transition', async () => {
      mockPrisma.jobOpening.findFirst.mockResolvedValue({ ...baseJob, status: 'draft' });

      await expect(service.update('job-id', { status: 'archived' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('allows closed→open transition', async () => {
      mockPrisma.jobOpening.findFirst.mockResolvedValue({ ...baseJob, status: 'closed' });
      mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(mockPrisma));
      mockPrisma.jobOpening.update.mockResolvedValue({ ...baseJob, status: 'open' });

      await expect(service.update('job-id', { status: 'open' })).resolves.toBeDefined();
    });

    it('allows draft→open transition', async () => {
      mockPrisma.jobOpening.findFirst.mockResolvedValue({ ...baseJob, status: 'draft' });
      mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(mockPrisma));
      mockPrisma.jobOpening.update.mockResolvedValue({ ...baseJob, status: 'open' });

      await expect(service.update('job-id', { status: 'open' })).resolves.toBeDefined();
    });

    it('throws 404 when job not found', async () => {
      mockPrisma.jobOpening.findFirst.mockResolvedValue(null);

      await expect(service.update('missing-id', { status: 'open' })).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
