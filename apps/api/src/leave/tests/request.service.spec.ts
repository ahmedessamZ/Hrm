import {
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';

// Minimal mocks for dependencies
const mockPrisma: any = {
  $transaction: jest.fn(),
  request: {
    findMany: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  vacationType: { findUnique: jest.fn() },
  attendanceType: { findUnique: jest.fn() },
  employee: { findUnique: jest.fn() },
  requestAttachment: { create: jest.fn() },
};

const mockStorage: any = {
  upload: jest.fn(),
  getUrl: jest.fn().mockReturnValue('https://cdn.example.com/file'),
};

const mockBalance: any = {
  workingDatesInRange: jest.fn(),
  daysInYear: jest.fn(),
  daysInMonth: jest.fn(),
  daysInIsoWeek: jest.fn(),
  calculateForYear: jest.fn(),
};

const mockApproval: any = {
  initialStageForSubmission: jest.fn(),
  employeeCancel: jest.fn(),
  adminCancel: jest.fn(),
};

const mockRequestSerializer: any = {
  serialize: jest.fn((r: any) => ({ ...r, approvals: [], attachments: [] })),
};

const mockListSerializer: any = {
  serializeMany: jest.fn((rs: any[]) => rs.map((r) => ({ id: r.id }))),
};

const mockBalanceSerializer: any = {
  serialize: jest.fn((d: any) => d),
  serializeMany: jest.fn((ds: any[]) => ds),
};

async function makeServiceModule() {
  const { RequestService } = await import('../request.service');
  return new RequestService(
    mockPrisma,
    mockStorage,
    mockBalance,
    mockApproval,
    mockRequestSerializer,
    mockListSerializer,
    mockBalanceSerializer,
    { generate: () => 'generated-id' } as never,
  );
}

const baseVt = {
  id: 'vt-1',
  name: 'Annual Leave',
  balance: 21,
  maxDaysPerMonth: null,
  maxDaysPerWeek: null,
  unlockAfterMonths: 0,
  noticeDays: 0,
  isPaid: true,
  requiresManagerApproval: false,
  requiresHrApproval: true,
  isActive: true,
};

const baseEmployee = {
  id: 'emp-1',
  reportingTo: null,
  companyDateOfJoining: new Date('2024-01-01'),
  status: 'active',
};

const baseRequest = {
  id: 'req-1',
  employeeId: 'emp-1',
  status: 'pending',
  currentStage: 'hr_review',
  approvals: [],
  attachments: [],
};

describe('RequestService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.$transaction.mockImplementation((fn: Function) => fn(mockPrisma));
  });

  describe('submitVacation', () => {
    it('happy path: submits vacation with working days', async () => {
      const service = await makeServiceModule();
      mockPrisma.vacationType.findUnique.mockResolvedValue(baseVt);
      mockPrisma.employee.findUnique.mockResolvedValue(baseEmployee);
      mockBalance.workingDatesInRange.mockResolvedValue(['2026-04-21', '2026-04-22', '2026-04-23']);
      mockPrisma.request.findFirst.mockResolvedValue(null);
      mockBalance.calculateForYear.mockResolvedValue({ unlocked: true, available: 21, total: 21, used: 0, pending: 0 });
      mockBalance.daysInYear.mockReturnValue(3);
      mockApproval.initialStageForSubmission.mockReturnValue({ status: 'pending', currentStage: 'hr_review' });
      mockPrisma.request.create.mockResolvedValue(baseRequest);
      mockPrisma.request.findUniqueOrThrow.mockResolvedValue(baseRequest);

      const result = await service.submitVacation('emp-1', {
        type: 'vacation',
        vacation_type_id: 'vt-1',
        reason: 'Holiday',
        start_date: '2026-04-21',
        end_date: '2026-04-23',
      });

      expect(mockPrisma.request.create).toHaveBeenCalled();
      expect(result.status).toBe('pending');
    });

    it('throws 422 when no working days in range', async () => {
      const service = await makeServiceModule();
      mockPrisma.vacationType.findUnique.mockResolvedValue(baseVt);
      mockPrisma.employee.findUnique.mockResolvedValue(baseEmployee);
      mockBalance.workingDatesInRange.mockResolvedValue([]);

      await expect(
        service.submitVacation('emp-1', {
          type: 'vacation',
          vacation_type_id: 'vt-1',
          reason: 'Holiday',
          start_date: '2026-04-18',
          end_date: '2026-04-19',
        }),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('throws 422 when balance is insufficient for the year', async () => {
      const service = await makeServiceModule();
      mockPrisma.vacationType.findUnique.mockResolvedValue(baseVt);
      mockPrisma.employee.findUnique.mockResolvedValue(baseEmployee);
      mockBalance.workingDatesInRange.mockResolvedValue(['2026-04-21', '2026-04-22', '2026-04-23']);
      mockPrisma.request.findFirst.mockResolvedValue(null);
      mockBalance.calculateForYear.mockResolvedValue({ unlocked: true, available: 2, total: 21, used: 19, pending: 0 });
      mockBalance.daysInYear.mockReturnValue(3);

      await expect(
        service.submitVacation('emp-1', {
          type: 'vacation',
          vacation_type_id: 'vt-1',
          reason: 'Holiday',
          start_date: '2026-04-21',
          end_date: '2026-04-23',
        }),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('throws 422 when unlock gate not passed', async () => {
      const service = await makeServiceModule();
      mockPrisma.vacationType.findUnique.mockResolvedValue(baseVt);
      mockPrisma.employee.findUnique.mockResolvedValue(baseEmployee);
      mockBalance.workingDatesInRange.mockResolvedValue(['2026-04-21']);
      mockPrisma.request.findFirst.mockResolvedValue(null);
      mockBalance.calculateForYear.mockResolvedValue({ unlocked: false, available: 0, total: 0, used: 0, pending: 0 });
      mockBalance.daysInYear.mockReturnValue(1);

      await expect(
        service.submitVacation('emp-1', {
          type: 'vacation',
          vacation_type_id: 'vt-1',
          reason: 'Holiday',
          start_date: '2026-04-21',
          end_date: '2026-04-21',
        }),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('throws 422 on overlap with existing request', async () => {
      const service = await makeServiceModule();
      mockPrisma.vacationType.findUnique.mockResolvedValue(baseVt);
      mockPrisma.employee.findUnique.mockResolvedValue(baseEmployee);
      mockBalance.workingDatesInRange.mockResolvedValue(['2026-04-21']);
      mockPrisma.request.findFirst.mockResolvedValue(baseRequest); // overlap found

      await expect(
        service.submitVacation('emp-1', {
          type: 'vacation',
          vacation_type_id: 'vt-1',
          reason: 'Holiday',
          start_date: '2026-04-21',
          end_date: '2026-04-21',
        }),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('throws 422 when monthly cap exceeded', async () => {
      const service = await makeServiceModule();
      const vtWithMonthLimit = { ...baseVt, maxDaysPerMonth: 3 };
      mockPrisma.vacationType.findUnique.mockResolvedValue(vtWithMonthLimit);
      mockPrisma.employee.findUnique.mockResolvedValue(baseEmployee);
      mockBalance.workingDatesInRange
        .mockResolvedValueOnce(['2026-05-04', '2026-05-05', '2026-05-06']) // new request dates
        .mockResolvedValue(['2026-05-01', '2026-05-02', '2026-05-03']); // existing request dates
      mockPrisma.request.findFirst.mockResolvedValue(null);
      mockBalance.calculateForYear.mockResolvedValue({ unlocked: true, available: 21, total: 21, used: 0, pending: 0 });
      mockBalance.daysInYear.mockReturnValue(3);
      mockBalance.daysInMonth.mockReturnValue(3);
      mockPrisma.request.findMany.mockResolvedValue([
        { startDate: new Date('2026-05-01'), endDate: new Date('2026-05-03') },
      ]);

      await expect(
        service.submitVacation('emp-1', {
          type: 'vacation',
          vacation_type_id: 'vt-1',
          reason: 'Holiday',
          start_date: '2026-05-04',
          end_date: '2026-05-06',
        }),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('rejects 6 attachments', async () => {
      const service = await makeServiceModule();
      const files = Array(6).fill({ buffer: Buffer.from(''), mimetype: 'application/pdf', originalname: 'x.pdf', size: 100 });
      await expect(
        service.submitVacation(
          'emp-1',
          { type: 'vacation', vacation_type_id: 'vt-1', reason: 'x', start_date: '2026-05-01', end_date: '2026-05-01' },
          files as any,
        ),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('rejects file over 5MB', async () => {
      const service = await makeServiceModule();
      const files = [{ buffer: Buffer.alloc(6 * 1024 * 1024), mimetype: 'application/pdf', originalname: 'x.pdf', size: 6 * 1024 * 1024 }];
      await expect(
        service.submitVacation(
          'emp-1',
          { type: 'vacation', vacation_type_id: 'vt-1', reason: 'x', start_date: '2026-05-01', end_date: '2026-05-01' },
          files as any,
        ),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('rejects unsupported MIME type', async () => {
      const service = await makeServiceModule();
      const files = [{ buffer: Buffer.from('x'), mimetype: 'application/msword', originalname: 'x.doc', size: 100 }];
      await expect(
        service.submitVacation(
          'emp-1',
          { type: 'vacation', vacation_type_id: 'vt-1', reason: 'x', start_date: '2026-05-01', end_date: '2026-05-01' },
          files as any,
        ),
      ).rejects.toThrow(UnprocessableEntityException);
    });
  });

  describe('listOwn', () => {
    it('scopes results to the requesting employee', async () => {
      const service = await makeServiceModule();
      mockPrisma.request.findMany.mockResolvedValue([baseRequest]);
      mockPrisma.request.count.mockResolvedValue(1);

      await service.listOwn('emp-1', { page: 1, per_page: 15, sort_by: 'created_at', sort_order: 'desc' });
      expect(mockPrisma.request.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ employeeId: 'emp-1' }) }),
      );
    });
  });

  describe('getById', () => {
    it('throws 403 when employee requests another employee request', async () => {
      const service = await makeServiceModule();
      mockPrisma.request.findUnique.mockResolvedValue({ ...baseRequest, employeeId: 'emp-other' });

      await expect(service.getById('req-1', { employeeId: 'emp-1' })).rejects.toThrow(ForbiddenException);
    });

    it('admin scope gets any request', async () => {
      const service = await makeServiceModule();
      mockPrisma.request.findUnique.mockResolvedValue(baseRequest);

      const result = await service.getById('req-1', 'admin');
      expect(result.id).toBe('req-1');
    });
  });

  describe('listToReview', () => {
    it('scopes to direct reports only', async () => {
      const service = await makeServiceModule();
      mockPrisma.request.findMany.mockResolvedValue([]);
      mockPrisma.request.count.mockResolvedValue(0);

      await service.listToReview('mgr-1', { page: 1, per_page: 15, sort_by: 'created_at', sort_order: 'desc' });
      expect(mockPrisma.request.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            employee: { reportingTo: 'mgr-1' },
            status: 'pending',
            currentStage: 'manager_review',
          }),
        }),
      );
    });

    it('returns empty list when caller has no direct reports', async () => {
      const service = await makeServiceModule();
      mockPrisma.request.findMany.mockResolvedValue([]);
      mockPrisma.request.count.mockResolvedValue(0);

      const result = await service.listToReview('mgr-no-reports', { page: 1, per_page: 15, sort_by: 'created_at', sort_order: 'desc' });
      expect(result.data).toHaveLength(0);
    });
  });

  describe('getByIdAsManager', () => {
    it('throws 403 when requester is not direct manager', async () => {
      const service = await makeServiceModule();
      mockPrisma.request.findUnique.mockResolvedValue({
        ...baseRequest,
        employee: { reportingTo: 'mgr-1' },
      });

      await expect(service.getByIdAsManager('req-1', 'wrong-mgr')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('submitAttendance', () => {
    it('throws 422 when end_time <= start_time', async () => {
      const service = await makeServiceModule();
      const at = { id: 'at-1', name: 'WFH', hasLimit: false, requiresApproval: true, isActive: true, maxHoursPerRequest: null };
      mockPrisma.attendanceType.findUnique.mockResolvedValue(at);
      mockPrisma.employee.findUnique.mockResolvedValue(baseEmployee);

      await expect(
        service.submitAttendance('emp-1', {
          type: 'attendance',
          attendance_type_id: 'at-1',
          reason: 'WFH',
          request_date: '2026-04-21',
          start_time: '14:00',
          end_time: '10:00',
        }),
      ).rejects.toThrow(UnprocessableEntityException);
    });
  });
});
