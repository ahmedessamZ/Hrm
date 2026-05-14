import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { DeviceTokenService } from '../device-token.service';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';

const mockPrisma = {
  deviceToken: {
    upsert: jest.fn(),
    deleteMany: jest.fn(),
  },
};

const employeeId = 'employee-uuid-1';

const baseToken = {
  id: 'token-uuid-1',
  employeeId,
  token: 'a'.repeat(100),
  platform: 'android' as const,
  lastUsedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('DeviceTokenService', () => {
  let service: DeviceTokenService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DeviceTokenService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: IdGeneratorService, useValue: { generate: () => 'generated-id' } },
      ],
    }).compile();

    service = module.get<DeviceTokenService>(DeviceTokenService);
    jest.clearAllMocks();
  });

  // ── register ──────────────────────────────────────────────────────────────────

  describe('register', () => {
    it('calls upsert with correct composite key', async () => {
      mockPrisma.deviceToken.upsert.mockResolvedValue(baseToken);
      await service.register(employeeId, { token: baseToken.token, platform: 'android' });
      expect(mockPrisma.deviceToken.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { employeeId_platform: { employeeId, platform: 'android' } },
          create: expect.objectContaining({ employeeId, platform: 'android' }),
          update: expect.objectContaining({ token: baseToken.token }),
        }),
      );
    });

    it('second registration with same platform replaces token (upsert)', async () => {
      const newToken = 'b'.repeat(100);
      mockPrisma.deviceToken.upsert.mockResolvedValue({ ...baseToken, token: newToken });
      const result = await service.register(employeeId, { token: newToken, platform: 'android' });
      expect(result.token).toBe(newToken);
      expect(mockPrisma.deviceToken.upsert).toHaveBeenCalledTimes(1);
    });
  });

  // ── remove ────────────────────────────────────────────────────────────────────

  describe('remove', () => {
    it('throws NotFoundException when no token for platform', async () => {
      mockPrisma.deviceToken.deleteMany.mockResolvedValue({ count: 0 });
      await expect(service.remove(employeeId, 'android')).rejects.toThrow(NotFoundException);
    });

    it('deletes token using composite key in single query', async () => {
      mockPrisma.deviceToken.deleteMany.mockResolvedValue({ count: 1 });
      await service.remove(employeeId, 'android');
      expect(mockPrisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { employeeId, platform: 'android' },
      });
    });
  });

  // ── cleanupStaleTokens ────────────────────────────────────────────────────────

  describe('cleanupStaleTokens', () => {
    it('calls deleteMany with correct date threshold', async () => {
      mockPrisma.deviceToken.deleteMany.mockResolvedValue({ count: 2 });
      await service.cleanupStaleTokens();
      const call = mockPrisma.deviceToken.deleteMany.mock.calls[0][0];
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

      expect(call.where.OR).toHaveLength(2);
      const threshold = call.where.OR[0].lastUsedAt.lt as Date;
      // Within 1 second of expected threshold
      expect(Math.abs(threshold.getTime() - ninetyDaysAgo.getTime())).toBeLessThan(1000);
    });

    it('handles lastUsedAt: null case', async () => {
      mockPrisma.deviceToken.deleteMany.mockResolvedValue({ count: 0 });
      await service.cleanupStaleTokens();
      const call = mockPrisma.deviceToken.deleteMany.mock.calls[0][0];
      expect(call.where.OR[1]).toEqual(
        expect.objectContaining({
          lastUsedAt: null,
          createdAt: expect.objectContaining({ lt: expect.any(Date) }),
        }),
      );
    });
  });
});
