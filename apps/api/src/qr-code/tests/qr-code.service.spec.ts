import { GoneException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { GenerateQrCodeSchema, QueryQrCodeSchema } from '@hrm/dto';
import { QrCodeService } from '../qr-code.service';

const NOW = new Date('2026-04-27T10:00:00Z');
const FUTURE = new Date('2026-04-27T20:00:00Z');
const PAST = new Date('2026-04-27T08:00:00Z');

const makeQrRow = (overrides: Partial<{
  id: string;
  code: string;
  generatedBy: string;
  expiresAt: Date;
  isActive: boolean;
  deactivatedAt: Date | null;
  createdAt: Date;
  generator: { id: string; name: string };
}> = {}) => ({
  id: 'qr-1',
  code: 'abc123',
  generatedBy: 'admin-1',
  expiresAt: FUTURE,
  isActive: true,
  deactivatedAt: null,
  createdAt: NOW,
  generator: { id: 'admin-1', name: 'Admin User' },
  ...overrides,
});

describe('QrCodeService', () => {
  let service: QrCodeService;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let prisma: any;
  let attendanceService: { checkIn: jest.Mock };

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(NOW);

    prisma = {
      qrCode: {
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(async (args: unknown[]) => Promise.all(args as Promise<unknown>[])),
    };

    attendanceService = { checkIn: jest.fn() };

    service = new QrCodeService(
      prisma as any,
      attendanceService as any,
      { generate: () => 'generated-id' } as any,
    );
  });

  afterEach(() => jest.useRealTimers());

  // ── generate ──────────────────────────────────────────────────────────────

  describe('generate', () => {
    it('creates QR code with default 10-hour expiry', async () => {
      const row = makeQrRow();
      prisma.qrCode.create.mockResolvedValue(row);

      const result = await service.generate('admin-1', { expires_in_hours: 10 });

      expect(prisma.qrCode.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ generatedBy: 'admin-1' }),
        }),
      );
      expect(result.is_active).toBe(true);
      expect(result.is_expired).toBe(false);
    });

    it('applies custom expires_in_hours', async () => {
      const row = makeQrRow({ expiresAt: new Date(NOW.getTime() + 3 * 3600 * 1000) });
      prisma.qrCode.create.mockResolvedValue(row);

      await service.generate('admin-1', { expires_in_hours: 3 });

      const createCall = prisma.qrCode.create.mock.calls[0][0];
      const expectedExpiry = new Date(NOW.getTime() + 3 * 3600 * 1000);
      expect(createCall.data.expiresAt.getTime()).toBeCloseTo(expectedExpiry.getTime(), -2);
    });

    it('generates a 64-char hex code', async () => {
      const capturedCodes: string[] = [];
      prisma.qrCode.create.mockImplementation(({ data }: any) => {
        capturedCodes.push(data.code);
        return Promise.resolve(makeQrRow({ code: data.code }));
      });

      await service.generate('admin-1', { expires_in_hours: 10 });

      expect(capturedCodes[0]).toHaveLength(64);
      expect(capturedCodes[0]).toMatch(/^[0-9a-f]+$/);
    });

    it('retries on P2002 and succeeds on second attempt', async () => {
      const p2002 = new PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: '5.0.0',
      });
      const row = makeQrRow();
      prisma.qrCode.create
        .mockRejectedValueOnce(p2002)
        .mockResolvedValueOnce(row);

      const result = await service.generate('admin-1', { expires_in_hours: 10 });

      expect(prisma.qrCode.create).toHaveBeenCalledTimes(2);
      expect(result.id).toBe('qr-1');
    });

    it('throws InternalServerErrorException after 3 P2002 failures', async () => {
      const p2002 = new PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: '5.0.0',
      });
      prisma.qrCode.create.mockRejectedValue(p2002);

      await expect(service.generate('admin-1', { expires_in_hours: 10 })).rejects.toBeInstanceOf(InternalServerErrorException);
      expect(prisma.qrCode.create).toHaveBeenCalledTimes(3);
    });
  });

  // ── findAll ────────────────────────────────────────────────────────────────

  describe('findAll', () => {
    const baseQuery = {
      sort_by: 'created_at' as const,
      sort_order: 'desc' as const,
      page: 1,
      limit: 15,
    };

    it('returns serialized list with pagination meta', async () => {
      prisma.$transaction.mockResolvedValue([[makeQrRow()], 1]);

      const { data, meta } = await service.findAll(baseQuery);

      expect(meta.total).toBe(1);
      expect(meta.page).toBe(1);
      expect(meta.limit).toBe(15);
      expect(meta.totalPages).toBe(1);
      expect(data[0].id).toBe('qr-1');
    });

    it('filters by is_active=false', async () => {
      prisma.$transaction.mockResolvedValue([[], 0]);

      await service.findAll({ ...baseQuery, is_active: false });

      const findManyCall = prisma.qrCode.findMany.mock.calls[0][0];
      expect(findManyCall.where).toEqual({ isActive: false });
    });

    it('filters by is_expired=true sets expiresAt.lt', async () => {
      prisma.$transaction.mockResolvedValue([[], 0]);

      await service.findAll({ ...baseQuery, is_expired: true });

      const findManyCall = prisma.qrCode.findMany.mock.calls[0][0];
      expect(findManyCall.where.expiresAt).toEqual({ lt: NOW });
    });

    it('applies pagination skip/take', async () => {
      prisma.$transaction.mockResolvedValue([[], 0]);

      await service.findAll({ ...baseQuery, page: 2, limit: 10 });

      const findManyCall = prisma.qrCode.findMany.mock.calls[0][0];
      expect(findManyCall.skip).toBe(10);
      expect(findManyCall.take).toBe(10);
      expect(findManyCall.orderBy).toEqual({ createdAt: 'desc' });
    });
  });

  // ── findById ───────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('returns serialized QR code', async () => {
      prisma.qrCode.findUnique.mockResolvedValue(makeQrRow());

      const result = await service.findById('qr-1');

      expect(result.id).toBe('qr-1');
    });

    it('throws NotFoundException for unknown id', async () => {
      prisma.qrCode.findUnique.mockResolvedValue(null);

      await expect(service.findById('bad-id')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // ── deactivate ─────────────────────────────────────────────────────────────

  describe('deactivate', () => {
    it('sets isActive=false and deactivatedAt and returns updated record', async () => {
      prisma.qrCode.update.mockResolvedValue(makeQrRow({ isActive: false, deactivatedAt: NOW }));

      const result = await service.deactivate('qr-1');

      expect(result.is_active).toBe(false);
      expect(result.deactivated_at).toBe(NOW.toISOString());
      expect(prisma.qrCode.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'qr-1' },
          data: expect.objectContaining({ isActive: false, deactivatedAt: expect.any(Date) }),
        }),
      );
    });

    it('deactivates an already-inactive code without error', async () => {
      const alreadyInactive = makeQrRow({ isActive: false, deactivatedAt: NOW });
      prisma.qrCode.update.mockResolvedValue(alreadyInactive);

      const result = await service.deactivate('qr-1');

      expect(result.is_active).toBe(false);
      expect(prisma.qrCode.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ isActive: false }),
        }),
      );
    });

    it('throws NotFoundException when QR code not found (P2025)', async () => {
      const p2025 = new PrismaClientKnownRequestError('Record not found', {
        code: 'P2025',
        clientVersion: '5.0.0',
      });
      prisma.qrCode.update.mockRejectedValue(p2025);

      await expect(service.deactivate('missing')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // ── validateAndCheckIn ─────────────────────────────────────────────────────

  describe('validateAndCheckIn', () => {
    it('delegates to AttendanceService.checkIn on valid active code', async () => {
      prisma.qrCode.findUnique.mockResolvedValue(makeQrRow());
      attendanceService.checkIn.mockResolvedValue({ message: 'Checked in' });

      await service.validateAndCheckIn('abc123', 'emp-1');

      expect(attendanceService.checkIn).toHaveBeenCalledWith('emp-1');
    });

    it('throws NotFoundException for unknown code', async () => {
      prisma.qrCode.findUnique.mockResolvedValue(null);

      await expect(service.validateAndCheckIn('bad', 'emp-1')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws GoneException (410) for deactivated code', async () => {
      prisma.qrCode.findUnique.mockResolvedValue(makeQrRow({ isActive: false }));

      await expect(service.validateAndCheckIn('abc123', 'emp-1')).rejects.toBeInstanceOf(GoneException);
    });

    it('throws GoneException (410) for expired code', async () => {
      prisma.qrCode.findUnique.mockResolvedValue(makeQrRow({ expiresAt: PAST }));

      await expect(service.validateAndCheckIn('abc123', 'emp-1')).rejects.toBeInstanceOf(GoneException);
    });

    it('propagates ConflictException from AttendanceService on duplicate check-in', async () => {
      const { ConflictException } = await import('@nestjs/common');
      prisma.qrCode.findUnique.mockResolvedValue(makeQrRow());
      attendanceService.checkIn.mockRejectedValue(new ConflictException('Already checked in'));

      await expect(service.validateAndCheckIn('abc123', 'emp-1')).rejects.toBeInstanceOf(ConflictException);
    });
  });

  // ── schemas ────────────────────────────────────────────────────────────────

  describe('schemas', () => {
    it('QueryQrCodeSchema rejects limit > 100', () => {
      expect(() => QueryQrCodeSchema.parse({ limit: 101 })).toThrow();
    });

    it('GenerateQrCodeSchema rejects expires_in_hours > 24', () => {
      expect(() => GenerateQrCodeSchema.parse({ expires_in_hours: 25 })).toThrow();
    });
  });
});
