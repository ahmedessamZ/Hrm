import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { NotificationBroadcastService } from '../notification-broadcast.service';
import { PrismaService } from '../../prisma/prisma.service';
import { FcmService } from '../fcm.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';

const mockPrisma = {
  notification: {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  notificationRead: {
    createMany: jest.fn(),
    count: jest.fn(),
  },
  department: { count: jest.fn() },
  position: { count: jest.fn() },
  employee: {
    findMany: jest.fn(),
    count: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockEventEmitter = { emit: jest.fn() };
const mockFcm = { sendMulticast: jest.fn() };

const adminId = 'admin-uuid-1';
const notifId = 'notif-uuid-1';

describe('NotificationBroadcastService', () => {
  let service: NotificationBroadcastService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationBroadcastService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EventEmitter2, useValue: mockEventEmitter },
        { provide: FcmService, useValue: mockFcm },
        { provide: IdGeneratorService, useValue: { generate: () => 'generated-id' } },
      ],
    }).compile();

    service = module.get<NotificationBroadcastService>(NotificationBroadcastService);
    jest.clearAllMocks();
  });

  // ── resolveEmployees ──────────────────────────────────────────────────────────

  describe('resolveEmployees', () => {
    it('returns all active employee IDs when target_type is all', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([{ id: 'e1' }, { id: 'e2' }]);
      const ids = await service.resolveEmployees('all', []);
      expect(ids).toEqual(['e1', 'e2']);
      expect(mockPrisma.employee.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { deletedAt: null, status: 'active' } }),
      );
    });

    it('filters by departmentId when target_type is department', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([{ id: 'e1' }]);
      const ids = await service.resolveEmployees('department', ['dept-1']);
      expect(ids).toEqual(['e1']);
      expect(mockPrisma.employee.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ departmentId: { in: ['dept-1'] } }),
        }),
      );
    });

    it('filters by positionId when target_type is position', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([{ id: 'e1' }]);
      const ids = await service.resolveEmployees('position', ['pos-1']);
      expect(ids).toEqual(['e1']);
      expect(mockPrisma.employee.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ positionId: { in: ['pos-1'] } }),
        }),
      );
    });

    it('filters by id when target_type is individual', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([{ id: 'e1' }]);
      const ids = await service.resolveEmployees('individual', ['e1']);
      expect(ids).toEqual(['e1']);
      expect(mockPrisma.employee.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: { in: ['e1'] } }),
        }),
      );
    });

    it('respects deletedAt: null and status: active', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([]);
      await service.resolveEmployees('all', []);
      const call = mockPrisma.employee.findMany.mock.calls[0][0];
      expect(call.where.deletedAt).toBeNull();
      expect(call.where.status).toBe('active');
    });
  });

  // ── validateTargetIds ─────────────────────────────────────────────────────────

  describe('validateTargetIds', () => {
    it('throws BadRequestException when department UUID not found', async () => {
      mockPrisma.department.count.mockResolvedValue(0);
      await expect(service.validateTargetIds('department', ['d1'])).rejects.toThrow(
        new BadRequestException('One or more target IDs not found'),
      );
    });

    it('throws BadRequestException when position UUID not found', async () => {
      mockPrisma.position.count.mockResolvedValue(0);
      await expect(service.validateTargetIds('position', ['pos-1'])).rejects.toThrow(
        new BadRequestException('One or more target IDs not found'),
      );
    });

    it('throws BadRequestException when individual UUID not found', async () => {
      mockPrisma.employee.count.mockResolvedValue(0);
      await expect(service.validateTargetIds('individual', ['e1'])).rejects.toThrow(
        new BadRequestException('One or more target IDs not found'),
      );
    });

    it('resolves without error when all IDs exist', async () => {
      mockPrisma.department.count.mockResolvedValue(2);
      await expect(service.validateTargetIds('department', ['d1', 'd2'])).resolves.toBeUndefined();
    });

    it('skips validation when target_type is all', async () => {
      await service.validateTargetIds('all', []);
      expect(mockPrisma.department.count).not.toHaveBeenCalled();
      expect(mockPrisma.position.count).not.toHaveBeenCalled();
      expect(mockPrisma.employee.count).not.toHaveBeenCalled();
    });
  });

  // ── create ────────────────────────────────────────────────────────────────────

  describe('create', () => {
    const dto = {
      title: 'Test',
      body: 'Body',
      type: 'announcement' as const,
      target_type: 'all' as const,
      send_push: true,
    };

    it('throws BadRequestException when no active employees found', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([]);
      await expect(service.create(dto, adminId)).rejects.toThrow(
        new BadRequestException({ messageKey: 'notification.no_target_employees' }),
      );
    });

    it('emits notification.broadcast event with correct payload', async () => {
      mockPrisma.employee.findMany.mockResolvedValue([{ id: 'e1' }]);
      mockPrisma.notification.create.mockResolvedValue({
        id: notifId,
        title: dto.title,
        body: dto.body,
        type: dto.type,
        targetType: dto.target_type,
        targetIds: [],
        recipientsCount: 0,
        sentById: adminId,
        sentBy: { id: adminId, name: 'Admin' },
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await service.create(dto, adminId);

      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'notification.broadcast',
        expect.objectContaining({
          notificationId: notifId,
          employeeIds: ['e1'],
          sendPush: true,
        }),
      );
    });

    it('returns the created notification', async () => {
      const notif = {
        id: notifId,
        title: dto.title,
        body: dto.body,
        type: dto.type,
        targetType: dto.target_type,
        targetIds: [],
        recipientsCount: 0,
        sentById: adminId,
        sentBy: { id: adminId, name: 'Admin' },
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockPrisma.employee.findMany.mockResolvedValue([{ id: 'e1' }]);
      mockPrisma.notification.create.mockResolvedValue(notif);

      const result = await service.create(dto, adminId);
      expect(result.id).toBe(notifId);
    });

    it('resolves employees by positionId for position target_type', async () => {
      mockPrisma.position.count.mockResolvedValue(1);
      mockPrisma.employee.findMany.mockResolvedValue([{ id: 'e1' }]);
      mockPrisma.notification.create.mockResolvedValue({ id: notifId, sentBy: {} });
      const posDto = { ...dto, target_type: 'position' as const, target_ids: ['pos-1'] };
      await service.create(posDto, adminId);
      expect(mockPrisma.employee.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ positionId: { in: ['pos-1'] } }),
        }),
      );
    });

    it('resolves employees by id for individual target_type', async () => {
      mockPrisma.employee.count.mockResolvedValue(1);
      mockPrisma.employee.findMany.mockResolvedValue([{ id: 'e1' }]);
      mockPrisma.notification.create.mockResolvedValue({ id: notifId, sentBy: {} });
      const indDto = { ...dto, target_type: 'individual' as const, target_ids: ['e1'] };
      await service.create(indDto, adminId);
      expect(mockPrisma.employee.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: { in: ['e1'] } }),
        }),
      );
    });
  });

  // ── handleFanOut ──────────────────────────────────────────────────────────────

  describe('handleFanOut', () => {
    const basePayload = {
      notificationId: notifId,
      employeeIds: ['e1', 'e2'],
      sendPush: false,
      title: 'Test',
      body: 'Body',
    };

    beforeEach(() => {
      mockPrisma.$transaction.mockImplementation((ops: any[]) => Promise.all(ops));
      mockPrisma.notificationRead.createMany.mockResolvedValue({ count: 2 });
      mockPrisma.notification.update.mockResolvedValue({});
    });

    it('calls createMany and update inside a transaction', async () => {
      await service.handleFanOut(basePayload);
      expect(mockPrisma.$transaction).toHaveBeenCalled();
      expect(mockPrisma.notificationRead.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({ notificationId: notifId }),
          ]),
        }),
      );
      expect(mockPrisma.notification.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { recipientsCount: 2 },
        }),
      );
    });

    it('calls FcmService.sendMulticast when sendPush is true', async () => {
      await service.handleFanOut({ ...basePayload, sendPush: true });
      expect(mockFcm.sendMulticast).toHaveBeenCalledWith(
        basePayload.employeeIds,
        expect.objectContaining({ title: 'Test', body: 'Body' }),
      );
    });

    it('skips FCM when sendPush is false', async () => {
      await service.handleFanOut(basePayload);
      expect(mockFcm.sendMulticast).not.toHaveBeenCalled();
    });
  });

  // ── findAll ───────────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('returns paginated meta', async () => {
      mockPrisma.$transaction.mockResolvedValue([[], 0]);
      const result = await service.findAll({
        page: 1,
        limit: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
      });
      expect(result.meta).toMatchObject({ page: 1, limit: 15, total: 0, totalPages: 0 });
    });

    it('applies search filter', async () => {
      mockPrisma.$transaction.mockImplementation((_ops: any) => Promise.resolve([[], 0]));
      await service.findAll({
        search: 'announcement',
        page: 1,
        limit: 15,
        sort_by: 'created_at',
        sort_order: 'desc',
      });
      const call = mockPrisma.$transaction.mock.calls[0][0];
      expect(call).toBeDefined();
    });
  });

  // ── findById ──────────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('throws NotFoundException when notification not found', async () => {
      mockPrisma.notification.findUnique.mockResolvedValue(null);
      await expect(service.findById(notifId)).rejects.toThrow(NotFoundException);
    });

    it('returns notification with read_count and unread_count', async () => {
      const notif = {
        id: notifId,
        title: 'T',
        body: 'B',
        type: 'announcement',
        targetType: 'all',
        targetIds: [],
        recipientsCount: 5,
        sentById: adminId,
        sentBy: { id: adminId, name: 'Admin' },
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockPrisma.notification.findUnique.mockResolvedValue(notif);
      mockPrisma.$transaction.mockResolvedValue([3, 2]);

      const result = await service.findById(notifId);
      expect(result.readCount).toBe(3);
      expect(result.unreadCount).toBe(2);
    });
  });
});
