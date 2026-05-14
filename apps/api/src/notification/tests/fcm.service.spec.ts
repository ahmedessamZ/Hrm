import { Test, TestingModule } from '@nestjs/testing';
import * as admin from 'firebase-admin';
import { FcmService } from '../fcm.service';
import { PrismaService } from '../../prisma/prisma.service';

const mockPrisma = {
  deviceToken: {
    findMany: jest.fn(),
    updateMany: jest.fn(),
  },
};

jest.mock('firebase-admin', () => ({
  apps: [],
  initializeApp: jest.fn(),
  credential: { cert: jest.fn().mockReturnValue({}) },
  messaging: jest.fn().mockReturnValue({
    sendEachForMulticast: jest.fn(),
  }),
}));

describe('FcmService', () => {
  let service: FcmService;
  const originalEnv = process.env;

  beforeEach(async () => {
    process.env = { ...originalEnv };
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FcmService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<FcmService>(FcmService);
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  // ── onModuleInit ──────────────────────────────────────────────────────────────

  describe('onModuleInit', () => {
    it('does not initialize Firebase when env var is absent', () => {
      delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
      service.onModuleInit();
      expect((service as any).initialized).toBe(false);
    });

    it('initializes Firebase when env var is present', () => {
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
        type: 'service_account',
        project_id: 'test',
        private_key: '-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----\n',
        client_email: 'test@test.iam.gserviceaccount.com',
      });
      service.onModuleInit();
      expect((service as any).initialized).toBe(true);
    });
  });

  // ── sendMulticast ─────────────────────────────────────────────────────────────

  describe('sendMulticast', () => {
    it('returns silently when Firebase not initialized', async () => {
      (service as any).initialized = false;
      await expect(
        service.sendMulticast(['e1'], { title: 'T', body: 'B' }),
      ).resolves.toBeUndefined();
      expect(mockPrisma.deviceToken.findMany).not.toHaveBeenCalled();
    });

    it('returns silently when no device tokens for given employee IDs', async () => {
      (service as any).initialized = true;
      mockPrisma.deviceToken.findMany.mockResolvedValue([]);
      await expect(
        service.sendMulticast(['e1'], { title: 'T', body: 'B' }),
      ).resolves.toBeUndefined();
      expect(admin.messaging().sendEachForMulticast).not.toHaveBeenCalled();
    });

    it('calls sendEachForMulticast with correct payload', async () => {
      (service as any).initialized = true;
      mockPrisma.deviceToken.findMany.mockResolvedValue([
        { id: 'token-id-1', token: 'fcm-token-1' },
      ]);
      (admin.messaging().sendEachForMulticast as jest.Mock).mockResolvedValue({
        responses: [{ success: true }],
      });
      mockPrisma.deviceToken.updateMany.mockResolvedValue({ count: 1 });

      await service.sendMulticast(['e1'], { title: 'Hello', body: 'World', data: { key: 'val' } });

      expect(admin.messaging().sendEachForMulticast).toHaveBeenCalledWith(
        expect.objectContaining({
          tokens: ['fcm-token-1'],
          notification: { title: 'Hello', body: 'World' },
          data: { key: 'val' },
        }),
      );
    });

    it('updates last_used_at on successful token responses', async () => {
      (service as any).initialized = true;
      mockPrisma.deviceToken.findMany.mockResolvedValue([
        { id: 'token-id-1', token: 'fcm-token-1' },
        { id: 'token-id-2', token: 'fcm-token-2' },
      ]);
      (admin.messaging().sendEachForMulticast as jest.Mock).mockResolvedValue({
        responses: [{ success: true }, { success: false, error: { message: 'invalid' } }],
      });
      mockPrisma.deviceToken.updateMany.mockResolvedValue({ count: 1 });

      await service.sendMulticast(['e1', 'e2'], { title: 'T', body: 'B' });

      expect(mockPrisma.deviceToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ['token-id-1'] } },
          data: expect.objectContaining({ lastUsedAt: expect.any(Date) }),
        }),
      );
    });

    it('logs failures without throwing', async () => {
      (service as any).initialized = true;
      mockPrisma.deviceToken.findMany.mockResolvedValue([
        { id: 'token-id-1', token: 'fcm-token-1' },
      ]);
      (admin.messaging().sendEachForMulticast as jest.Mock).mockResolvedValue({
        responses: [{ success: false, error: { message: 'token expired' } }],
      });
      mockPrisma.deviceToken.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.sendMulticast(['e1'], { title: 'T', body: 'B' }),
      ).resolves.toBeUndefined();
    });
  });
});
