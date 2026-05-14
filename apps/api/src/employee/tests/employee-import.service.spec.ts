/// <reference types="multer" />
jest.mock('bcryptjs', () => ({ hash: jest.fn().mockResolvedValue('hashed') }));
import { EmployeeImportService } from '../employee-import.service';

describe('EmployeeImportService', () => {
  let service: EmployeeImportService;
  let prisma: Record<string, any>;
  let employeeIdService: Record<string, any>;
  let mailService: Record<string, any>;

  const mockDepartments = [{ id: 'dept-1', name: 'Engineering', isActive: true }];
  const mockPositions = [
    { id: 'pos-1', name: 'Backend Developer', departmentId: 'dept-1', isActive: true, department: mockDepartments[0] },
  ];

  beforeEach(() => {
    let idCounter = 0;
    prisma = {
      department: { findMany: jest.fn().mockResolvedValue(mockDepartments) },
      position: { findMany: jest.fn().mockResolvedValue(mockPositions) },
      employee: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'new-uuid' }),
      },
      $transaction: jest.fn().mockImplementation(async (cb: Function) => cb(prisma)),
    };
    employeeIdService = {
      generate: jest.fn().mockImplementation(() => {
        idCounter++;
        return Promise.resolve(`EMP-${String(idCounter).padStart(4, '0')}`);
      }),
    };
    mailService = { sendWelcomeEmail: jest.fn().mockResolvedValue(undefined) };

    service = new EmployeeImportService(
      prisma as never,
      employeeIdService as never,
      mailService as never,
      { generate: () => 'generated-id' } as never,
    );
  });

  describe('importFromFile — CSV', () => {
    it('should import valid rows and report failures', async () => {
      const csv = [
        'name,email,phone,department_name,position_name,gender,contract_type,level,company_date_of_joining',
        'Sara Khaled,sara@company.com,+201000001,Engineering,Backend Developer,female,permanent,junior,2025-01-15',
        'Omar Ali,omar@company.com,+201000002,Engineering,Backend Developer,male,fulltime,mid,2024-06-01',
        'Bad Row,not-an-email,,Engineering,Backend Developer,male,permanent,junior,2024-06-01',
      ].join('\n');

      const file = {
        buffer: Buffer.from(csv),
        mimetype: 'text/csv',
        originalname: 'employees.csv',
      } as Express.Multer.File;

      const result = await service.importFromFile(file);

      expect(result.data.imported).toBe(2);
      expect(result.data.failed).toBeGreaterThanOrEqual(1);
      expect(result.data.errors.length).toBeGreaterThanOrEqual(1);
      expect(mailService.sendWelcomeEmail).toHaveBeenCalledTimes(2);
    });

    it('should handle duplicate email in import', async () => {
      prisma.employee.findUnique
        .mockResolvedValueOnce(null) // first row — ok
        .mockResolvedValueOnce({ id: 'existing' }); // second row — duplicate

      const csv = [
        'name,email,phone,department_name,position_name,gender,contract_type,level,company_date_of_joining',
        'User A,a@company.com,+201,Engineering,Backend Developer,male,permanent,junior,2024-01-01',
        'User B,existing@company.com,+202,Engineering,Backend Developer,female,fulltime,mid,2024-01-01',
      ].join('\n');

      const file = {
        buffer: Buffer.from(csv),
        mimetype: 'text/csv',
        originalname: 'test.csv',
      } as Express.Multer.File;

      const result = await service.importFromFile(file);

      expect(result.data.imported).toBe(1);
      expect(result.data.errors).toContainEqual(
        expect.objectContaining({ field: 'email', message: 'Email already exists' }),
      );
    });
  });

  describe('date parsing', () => {
    it('should parse various date formats in CSV rows', async () => {
      const csv = [
        'name,email,phone,department_name,position_name,gender,contract_type,level,company_date_of_joining',
        'A,a@test.com,+201,Engineering,Backend Developer,male,permanent,junior,15/01/2024',
      ].join('\n');

      const file = {
        buffer: Buffer.from(csv),
        mimetype: 'text/csv',
        originalname: 'test.csv',
      } as Express.Multer.File;

      const result = await service.importFromFile(file);
      // DD/MM/YYYY should be parsed successfully
      expect(result.data.imported).toBe(1);
    });
  });
});
