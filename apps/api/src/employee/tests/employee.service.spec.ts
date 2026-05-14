import * as bcrypt from 'bcryptjs';
import {
  NotFoundException,
  ConflictException,
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EmployeeService } from '../employee.service';

describe('EmployeeService', () => {
  let service: EmployeeService;
  let prisma: Record<string, any>;
  let employeeIdService: Record<string, any>;
  let mailService: Record<string, any>;
  let storageService: Record<string, any>;

  beforeEach(() => {
    prisma = {
      employee: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
      department: { findUnique: jest.fn(), findFirst: jest.fn() },
      position: { findUnique: jest.fn(), findFirst: jest.fn() },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    employeeIdService = { generate: jest.fn().mockResolvedValue('EMP-0001') };
    mailService = { sendWelcomeEmail: jest.fn().mockResolvedValue(undefined) };
    storageService = {
      toFileResource: jest.fn().mockReturnValue(null),
      getUrl: jest.fn().mockReturnValue('http://test/avatar.jpg'),
    };

    service = new EmployeeService(
      prisma as never,
      employeeIdService as never,
      mailService as never,
      storageService as never,
      { generate: () => 'generated-id' } as never,
    );
  });

  describe('create', () => {
    const dto = {
      name: 'Test User',
      email: 'test@example.com',
      password: 'password123',
      phone: '+201234567890',
      department_id: 'dept-uuid',
      position_id: 'pos-uuid',
      gender: 'male' as const,
      level: 'junior' as const,
      contract_type: 'permanent' as const,
      company_date_of_joining: '2024-01-01',
    };

    it('should create an employee with hashed password and generated ID', async () => {
      prisma.employee.findUnique.mockResolvedValue(null);
      prisma.department.findFirst.mockResolvedValue({ id: 'dept-uuid', name: 'Eng', isActive: true, deletedAt: null });
      prisma.position.findFirst.mockResolvedValue({ id: 'pos-uuid', name: 'Dev', isActive: true, deletedAt: null });
      prisma.employee.create.mockResolvedValue({
        id: 'new-uuid',
        employeeId: 'EMP-0001',
        ...dto,
        password: 'hashed',
        department: { id: 'dept-uuid', name: 'Eng' },
        position: { id: 'pos-uuid', name: 'Dev' },
        manager: null,
        avatar: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        companyDateOfJoining: new Date('2024-01-01'),
        deletedAt: null,
      });

      const result = await service.create(dto);

      expect(result.messageKey).toBe('employee.created');
      expect(result.data.employee_id).toBe('EMP-0001');
      expect(employeeIdService.generate).toHaveBeenCalled();
      expect(mailService.sendWelcomeEmail).toHaveBeenCalledWith('test@example.com', 'password123');

      // Verify password was hashed (not stored raw)
      const createCall = prisma.employee.create.mock.calls[0][0];
      const storedPassword = createCall.data.password;
      expect(storedPassword).not.toBe('password123');
      expect(await bcrypt.compare('password123', storedPassword)).toBe(true);
    });

    it('should throw ConflictException for duplicate email', async () => {
      prisma.employee.findUnique.mockResolvedValue({ id: 'existing' });

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });

    it('should throw UnprocessableEntityException for non-existent department (M05)', async () => {
      prisma.employee.findUnique.mockResolvedValue(null);
      prisma.department.findFirst.mockResolvedValue(null);

      await expect(service.create(dto)).rejects.toThrow(UnprocessableEntityException);
    });

    it('should throw UnprocessableEntityException for inactive department (M05)', async () => {
      prisma.employee.findUnique.mockResolvedValue(null);
      prisma.department.findFirst.mockResolvedValue(null); // isActive:true filter excludes inactive

      await expect(service.create(dto)).rejects.toMatchObject({
        response: expect.objectContaining({
          errors: expect.objectContaining({ department_id: expect.any(Array) }),
        }),
      });
    });

    it('should throw UnprocessableEntityException for soft-deleted department (M05)', async () => {
      prisma.employee.findUnique.mockResolvedValue(null);
      prisma.department.findFirst.mockResolvedValue(null); // deletedAt:null filter excludes deleted

      await expect(service.create(dto)).rejects.toThrow(UnprocessableEntityException);
    });

    it('should throw UnprocessableEntityException for non-existent/inactive position (M05)', async () => {
      prisma.employee.findUnique.mockResolvedValue(null);
      prisma.department.findFirst.mockResolvedValue({ id: 'dept-uuid', name: 'Eng', isActive: true, deletedAt: null });
      prisma.position.findFirst.mockResolvedValue(null);

      await expect(service.create(dto)).rejects.toMatchObject({
        response: expect.objectContaining({
          errors: expect.objectContaining({ position_id: expect.any(Array) }),
        }),
      });
    });
  });

  describe('findById', () => {
    it('should return employee when found', async () => {
      prisma.employee.findFirst.mockResolvedValue({
        id: 'uuid',
        employeeId: 'EMP-0001',
        name: 'Test',
        email: 'test@example.com',
        department: { id: 'd', name: 'Eng' },
        position: { id: 'p', name: 'Dev' },
        manager: null,
        avatar: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        companyDateOfJoining: new Date(),
        deletedAt: null,
      });

      const result = await service.findById('uuid');
      expect(result.data.employee_id).toBe('EMP-0001');
    });

    it('should throw NotFoundException when not found', async () => {
      prisma.employee.findFirst.mockResolvedValue(null);
      await expect(service.findById('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('should update only provided fields', async () => {
      prisma.employee.findFirst.mockResolvedValue({
        id: 'uuid',
        email: 'old@example.com',
        deletedAt: null,
      });
      prisma.employee.update.mockResolvedValue({
        id: 'uuid',
        employeeId: 'EMP-0001',
        name: 'Updated Name',
        email: 'old@example.com',
        department: { id: 'd', name: 'Eng' },
        position: { id: 'p', name: 'Dev' },
        manager: null,
        avatar: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        companyDateOfJoining: new Date(),
        deletedAt: null,
      });

      const result = await service.update('uuid', { name: 'Updated Name' });
      expect(result.messageKey).toBe('employee.updated');
    });

    it('should throw ConflictException if email changed to existing', async () => {
      prisma.employee.findFirst.mockResolvedValue({
        id: 'uuid',
        email: 'old@example.com',
        deletedAt: null,
      });
      prisma.employee.findUnique.mockResolvedValue({ id: 'other' });

      await expect(
        service.update('uuid', { email: 'taken@example.com' }),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw BadRequestException for self-referencing reporting_to', async () => {
      prisma.employee.findFirst.mockResolvedValue({
        id: 'uuid',
        email: 'test@example.com',
        deletedAt: null,
      });

      await expect(
        service.update('uuid', { reporting_to: 'uuid' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('softDelete', () => {
    it('should set deletedAt timestamp', async () => {
      prisma.employee.findFirst.mockResolvedValue({ id: 'uuid', deletedAt: null });
      prisma.employee.update.mockResolvedValue({ id: 'uuid' });

      const result = await service.softDelete('uuid');
      expect(result.messageKey).toBe('employee.deleted');
      expect(prisma.employee.update).toHaveBeenCalledWith({
        where: { id: 'uuid' },
        data: { deletedAt: expect.any(Date) },
      });
    });

    it('should throw NotFoundException for already deleted employee', async () => {
      prisma.employee.findFirst.mockResolvedValue(null);
      await expect(service.softDelete('uuid')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('should filter by deletedAt: null by default', async () => {
      prisma.employee.findMany.mockResolvedValue([]);
      prisma.employee.count.mockResolvedValue(0);

      await service.findAll({
        page: 1,
        per_page: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
      });

      expect(prisma.employee.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deletedAt: null }),
        }),
      );
    });

    it('should apply search filter across name, email, employee_id', async () => {
      prisma.employee.findMany.mockResolvedValue([]);
      prisma.employee.count.mockResolvedValue(0);

      await service.findAll({
        search: 'ahmed',
        page: 1,
        per_page: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
      });

      const call = prisma.employee.findMany.mock.calls[0][0];
      expect(call.where.OR).toHaveLength(3);
    });
  });
});
