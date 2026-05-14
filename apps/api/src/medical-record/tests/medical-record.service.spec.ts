import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MedicalRecordService } from '../medical-record.service';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';

const mockEmployee = { id: 'emp-1', name: 'Ahmed Essam', employeeId: 'EMP001', deletedAt: null };
const mockRecord = {
  id: 'rec-1',
  employeeId: 'emp-1',
  insuranceStatus: 'done',
  insuranceRelation: 'self',
  insuranceNumber: 'INS-001',
  annualCost: 12000,
  monthlyCost: 1000,
  activationDate: new Date('2025-01-01'),
  deactivationDate: null,
  notes: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  employee: mockEmployee,
};

const mockPrisma = {
  medicalRecord: {
    findMany:  jest.fn(),
    findUnique: jest.fn(),
    create:    jest.fn(),
    update:    jest.fn(),
    delete:    jest.fn(),
    count:     jest.fn(),
  },
  employee: {
    findUnique: jest.fn(),
  },
};

describe('MedicalRecordService', () => {
  let service: MedicalRecordService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MedicalRecordService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: IdGeneratorService, useValue: { generate: () => 'generated-id' } },
      ],
    }).compile();

    service = module.get<MedicalRecordService>(MedicalRecordService);
    jest.clearAllMocks();
  });

  // ── findById ─────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('returns record when found', async () => {
      mockPrisma.medicalRecord.findUnique.mockResolvedValue(mockRecord);
      const result = await service.findById('rec-1');
      expect(result).toEqual(mockRecord);
    });

    it('throws NotFoundException when record not found', async () => {
      mockPrisma.medicalRecord.findUnique.mockResolvedValue(null);
      await expect(service.findById('missing')).rejects.toThrow(NotFoundException);
    });
  });

  // ── create ───────────────────────────────────────────────────────────────

  describe('create', () => {
    const dto = {
      employee_id:        'emp-1',
      insurance_status:   'done' as const,
      insurance_relation: 'self' as const,
      annual_cost:        12000,
      monthly_cost:       1000,
    };

    it('throws NotFoundException when employee not found', async () => {
      mockPrisma.employee.findUnique.mockResolvedValue(null);
      await expect(service.create(dto)).rejects.toThrow(NotFoundException);
    });

    it('creates and returns record when employee exists', async () => {
      mockPrisma.employee.findUnique.mockResolvedValue(mockEmployee);
      mockPrisma.medicalRecord.create.mockResolvedValue(mockRecord);
      const result = await service.create(dto);
      expect(result).toEqual(mockRecord);
      expect(mockPrisma.medicalRecord.create).toHaveBeenCalledTimes(1);
    });

    it('allows multiple records per employee', async () => {
      mockPrisma.employee.findUnique.mockResolvedValue(mockEmployee);
      mockPrisma.medicalRecord.create.mockResolvedValue(mockRecord);
      await service.create(dto);
      await service.create({ ...dto, insurance_relation: 'spouse' });
      expect(mockPrisma.medicalRecord.create).toHaveBeenCalledTimes(2);
    });
  });

  // ── update ───────────────────────────────────────────────────────────────

  describe('update', () => {
    it('throws NotFoundException when record not found', async () => {
      mockPrisma.medicalRecord.findUnique.mockResolvedValue(null);
      await expect(service.update('missing', { insurance_status: 'pending' })).rejects.toThrow(NotFoundException);
    });

    it('updates record successfully', async () => {
      mockPrisma.medicalRecord.findUnique.mockResolvedValue(mockRecord);
      mockPrisma.medicalRecord.update.mockResolvedValue({ ...mockRecord, insuranceStatus: 'pending' });
      const result = await service.update('rec-1', { insurance_status: 'pending' });
      expect(result.insuranceStatus).toBe('pending');
    });

    it('allows update on deactivated record', async () => {
      const deactivated = { ...mockRecord, deactivationDate: new Date('2026-01-01') };
      mockPrisma.medicalRecord.findUnique.mockResolvedValue(deactivated);
      mockPrisma.medicalRecord.update.mockResolvedValue({ ...deactivated, notes: 'updated' });
      await expect(service.update('rec-1', { notes: 'updated' })).resolves.toBeDefined();
    });

    it('throws BadRequestException when partial update sets deactivation_date before existing activation_date', async () => {
      const withActivation = { ...mockRecord, activationDate: new Date('2026-01-01'), deactivationDate: null };
      mockPrisma.medicalRecord.findUnique.mockResolvedValue(withActivation);
      await expect(service.update('rec-1', { deactivation_date: '2025-01-01' })).rejects.toThrow(BadRequestException);
    });

    it('allows partial update when deactivation_date is on or after existing activation_date', async () => {
      const withActivation = { ...mockRecord, activationDate: new Date('2026-01-01'), deactivationDate: null };
      mockPrisma.medicalRecord.findUnique.mockResolvedValue(withActivation);
      mockPrisma.medicalRecord.update.mockResolvedValue({ ...withActivation, deactivationDate: new Date('2026-06-01') });
      await expect(service.update('rec-1', { deactivation_date: '2026-06-01' })).resolves.toBeDefined();
    });
  });

  // ── remove ───────────────────────────────────────────────────────────────

  describe('remove', () => {
    it('throws NotFoundException when record not found', async () => {
      mockPrisma.medicalRecord.findUnique.mockResolvedValue(null);
      await expect(service.remove('missing')).rejects.toThrow(NotFoundException);
    });

    it('deletes record successfully', async () => {
      mockPrisma.medicalRecord.findUnique.mockResolvedValue(mockRecord);
      mockPrisma.medicalRecord.delete.mockResolvedValue(mockRecord);
      await expect(service.remove('rec-1')).resolves.toBeUndefined();
      expect(mockPrisma.medicalRecord.delete).toHaveBeenCalledWith({ where: { id: 'rec-1' } });
    });
  });

  // ── findAll ──────────────────────────────────────────────────────────────

  describe('findAll', () => {
    const baseQuery = {
      sort_by: 'created_at' as const,
      sort_order: 'desc' as const,
      page: 1,
      limit: 15,
    };

    it('returns paginated result with correct meta', async () => {
      mockPrisma.medicalRecord.findMany.mockResolvedValue([mockRecord]);
      mockPrisma.medicalRecord.count.mockResolvedValue(1);
      const result = await service.findAll(baseQuery);
      expect(result.data).toHaveLength(1);
      expect(result.meta).toEqual({ page: 1, limit: 15, total: 1, totalPages: 1 });
    });

    it('applies insurance_status filter when provided', async () => {
      mockPrisma.medicalRecord.findMany.mockResolvedValue([]);
      mockPrisma.medicalRecord.count.mockResolvedValue(0);
      await service.findAll({ ...baseQuery, insurance_status: 'done' });
      const whereArg = mockPrisma.medicalRecord.findMany.mock.calls[0][0].where;
      expect(whereArg).toMatchObject({ insuranceStatus: 'done' });
    });

    it('applies search filter as case-insensitive employee name contains', async () => {
      mockPrisma.medicalRecord.findMany.mockResolvedValue([]);
      mockPrisma.medicalRecord.count.mockResolvedValue(0);
      await service.findAll({ ...baseQuery, search: 'ahmed' });
      const whereArg = mockPrisma.medicalRecord.findMany.mock.calls[0][0].where;
      expect(whereArg).toMatchObject({
        employee: { name: { contains: 'ahmed', mode: 'insensitive' } },
      });
    });

    it('returns all records when no filters provided', async () => {
      mockPrisma.medicalRecord.findMany.mockResolvedValue([mockRecord, mockRecord]);
      mockPrisma.medicalRecord.count.mockResolvedValue(2);
      const result = await service.findAll(baseQuery);
      expect(result.data).toHaveLength(2);
    });
  });

  // ── findByEmployee ───────────────────────────────────────────────────────

  describe('findByEmployee', () => {
    it('throws NotFoundException when employee not found', async () => {
      mockPrisma.employee.findUnique.mockResolvedValue(null);
      await expect(service.findByEmployee('missing')).rejects.toThrow(NotFoundException);
    });

    it('returns empty array when employee exists but has no records', async () => {
      mockPrisma.employee.findUnique.mockResolvedValue(mockEmployee);
      mockPrisma.medicalRecord.findMany.mockResolvedValue([]);
      const result = await service.findByEmployee('emp-1');
      expect(result).toEqual([]);
    });

    it('returns all records for an employee with multiple records', async () => {
      const spouseRecord = { ...mockRecord, id: 'rec-2', insuranceRelation: 'spouse' };
      mockPrisma.employee.findUnique.mockResolvedValue(mockEmployee);
      mockPrisma.medicalRecord.findMany.mockResolvedValue([mockRecord, spouseRecord]);
      const result = await service.findByEmployee('emp-1');
      expect(result).toHaveLength(2);
    });
  });
});
