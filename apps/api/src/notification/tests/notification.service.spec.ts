import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { NotificationService } from '../notification.service';
import { PrismaService } from '../../prisma/prisma.service';

const mockPrisma = {
  notificationRead: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    count: jest.fn(),
  },
  $transaction: jest.fn(),
};

const employeeId = 'employee-uuid-1';
const otherEmployeeId = 'employee-uuid-2';
const readId = 'read-uuid-1';

const baseRead = {
  id: readId,
  notificationId: 'notif-uuid-1',
  employeeId,
  readAt: null,
  createdAt: new Date(),
  notification: { id: 'notif-uuid-1', title: 'Test', body: 'Body', type: 'announcement' },
};

describe('NotificationService', () => {
  let service: NotificationService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<NotificationService>(NotificationService);
    jest.clearAllMocks();
  });

  // ── findAll ───────────────────────────────────────────────────────────────────

  describe('findAll', () => {
    it('scopes query to the authenticated employee', async () => {
      mockPrisma.$transaction.mockResolvedValue([[baseRead], 1]);
      await service.findAll(employeeId, { page: 1, limit: 15 });
      expect(mockPrisma.notificationRead.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ employeeId }) }),
      );
    });

    it('sets readAt: null filter when is_read is false', async () => {
      mockPrisma.$transaction.mockResolvedValue([[], 0]);
      await service.findAll(employeeId, { is_read: false, page: 1, limit: 15 });
      expect(mockPrisma.notificationRead.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ readAt: null }) }),
      );
    });

    it('sets readAt: { not: null } filter when is_read is true', async () => {
      mockPrisma.$transaction.mockResolvedValue([[], 0]);
      await service.findAll(employeeId, { is_read: true, page: 1, limit: 15 });
      expect(mockPrisma.notificationRead.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ readAt: { not: null } }) }),
      );
    });

    it('applies type filter via notification relation', async () => {
      mockPrisma.$transaction.mockResolvedValue([[], 0]);
      await service.findAll(employeeId, { type: 'announcement', page: 1, limit: 15 });
      expect(mockPrisma.notificationRead.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ notification: { type: 'announcement' } }),
        }),
      );
    });

    it('returns paginated meta', async () => {
      mockPrisma.$transaction.mockResolvedValue([[], 0]);
      const result = await service.findAll(employeeId, { page: 2, limit: 10 });
      expect(result.meta).toMatchObject({ page: 2, limit: 10, total: 0, totalPages: 0 });
    });
  });

  // ── markRead ──────────────────────────────────────────────────────────────────

  describe('markRead', () => {
    it('throws NotFoundException when record belongs to different employee', async () => {
      mockPrisma.notificationRead.findUnique.mockResolvedValue({
        ...baseRead,
        employeeId: otherEmployeeId,
      });
      await expect(service.markRead(employeeId, readId)).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException when record not found', async () => {
      mockPrisma.notificationRead.findUnique.mockResolvedValue(null);
      await expect(service.markRead(employeeId, readId)).rejects.toThrow(NotFoundException);
    });

    it('returns existing record with relation when already read (idempotent)', async () => {
      const alreadyRead = { ...baseRead, readAt: new Date('2026-01-01') };
      mockPrisma.notificationRead.findUnique.mockResolvedValue(alreadyRead);
      await service.markRead(employeeId, readId);
      expect(mockPrisma.notificationRead.update).not.toHaveBeenCalled();
      expect(mockPrisma.notificationRead.findUnique).toHaveBeenCalledTimes(2);
    });

    it('sets read_at on unread record', async () => {
      mockPrisma.notificationRead.findUnique.mockResolvedValue(baseRead);
      const updated = { ...baseRead, readAt: new Date() };
      mockPrisma.notificationRead.update.mockResolvedValue(updated);
      const result = await service.markRead(employeeId, readId);
      expect(mockPrisma.notificationRead.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { readAt: expect.any(Date) } }),
      );
      expect(result!.readAt).not.toBeNull();
    });
  });

  // ── markAllRead ───────────────────────────────────────────────────────────────

  describe('markAllRead', () => {
    it('calls updateMany with correct where clause', async () => {
      mockPrisma.notificationRead.updateMany.mockResolvedValue({ count: 3 });
      await service.markAllRead(employeeId);
      expect(mockPrisma.notificationRead.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { employeeId, readAt: null },
          data: expect.objectContaining({ readAt: expect.any(Date) }),
        }),
      );
    });
  });

  // ── unreadCount ───────────────────────────────────────────────────────────────

  describe('unreadCount', () => {
    it('returns correct count', async () => {
      mockPrisma.notificationRead.count.mockResolvedValue(5);
      const count = await service.unreadCount(employeeId);
      expect(count).toBe(5);
      expect(mockPrisma.notificationRead.count).toHaveBeenCalledWith(
        expect.objectContaining({ where: { employeeId, readAt: null } }),
      );
    });
  });
});
