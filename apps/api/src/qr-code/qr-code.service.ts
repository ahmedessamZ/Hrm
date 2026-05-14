import {
  GoneException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { AttendanceService } from '../attendance/attendance.service';
import { serializeQrCode } from './serializers/qr-code.serializer';
import type { QrCodeResource } from '@hrm/types';
import type { CheckInResponse } from '@hrm/types';
import type { GenerateQrCodeDto, QueryQrCodeDto } from '@hrm/dto';

const GENERATOR_SELECT = { id: true, name: true } as const;

@Injectable()
export class QrCodeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attendanceService: AttendanceService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async generate(adminId: string, dto: GenerateQrCodeDto): Promise<QrCodeResource> {
    const expiresInHours = dto.expires_in_hours;
    const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

    const MAX_RETRIES = 3;
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      const code = randomBytes(32).toString('hex');
      try {
        const qrCode = await this.prisma.qrCode.create({
          data: { id: this.idGen.generate(), code, generatedBy: adminId, expiresAt },
          include: { generator: { select: GENERATOR_SELECT } },
        });
        return serializeQrCode(qrCode);
      } catch (err) {
        const isCollision = err instanceof PrismaClientKnownRequestError && err.code === 'P2002';
        if (!isCollision) throw err;
        // P2002: try next iteration; if all retries exhausted, fall through below
      }
    }

    throw new InternalServerErrorException({ messageKey: 'qr_code.unable_to_generate' });
  }

  async findAll(query: QueryQrCodeDto): Promise<{ data: QrCodeResource[]; meta: { page: number; limit: number; total: number; totalPages: number } }> {
    const { is_active, is_expired, sort_by, sort_order, page, limit } = query;
    const now = new Date();

    const where: Prisma.QrCodeWhereInput = {};
    if (is_active !== undefined) where.isActive = is_active;
    if (is_expired !== undefined) {
      where.expiresAt = is_expired ? { lt: now } : { gte: now };
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.qrCode.findMany({
        where,
        orderBy: { [sort_by === 'expires_at' ? 'expiresAt' : 'createdAt']: sort_order },
        skip: (page - 1) * limit,
        take: limit,
        include: { generator: { select: GENERATOR_SELECT } },
      }),
      this.prisma.qrCode.count({ where }),
    ]);

    return {
      data: rows.map(serializeQrCode),
      meta: {
        page,
        limit,
        total,
        totalPages: limit > 0 ? Math.ceil(total / limit) : 0,
      },
    };
  }

  async findById(id: string): Promise<QrCodeResource> {
    const qrCode = await this.prisma.qrCode.findUnique({
      where: { id },
      include: { generator: { select: GENERATOR_SELECT } },
    });

    if (!qrCode) throw new NotFoundException({ messageKey: 'qr_code.not_found' });
    return serializeQrCode(qrCode);
  }

  async deactivate(id: string): Promise<QrCodeResource> {
    try {
      const updated = await this.prisma.qrCode.update({
        where: { id },
        data: { isActive: false, deactivatedAt: new Date() },
        include: { generator: { select: GENERATOR_SELECT } },
      });
      return serializeQrCode(updated);
    } catch (err) {
      if (err instanceof PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new NotFoundException({ messageKey: 'qr_code.not_found' });
      }
      throw err;
    }
  }

  async validateAndCheckIn(code: string, employeeId: string): Promise<CheckInResponse> {
    const qrCode = await this.prisma.qrCode.findUnique({ where: { code } });

    if (!qrCode) throw new NotFoundException({ messageKey: 'qr_code.not_found' });

    if (!qrCode.isActive) throw new GoneException('QR code has been deactivated');

    if (qrCode.expiresAt < new Date()) throw new GoneException('QR code has expired');

    return this.attendanceService.checkIn(employeeId);
  }
}
