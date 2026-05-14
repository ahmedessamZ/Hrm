import { Injectable } from '@nestjs/common';
import { Prisma, type AzureOperation } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';

@Injectable()
export class AzureAuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async log(
    actorAdminId: string | null,
    targetUpn: string,
    operation: AzureOperation,
    mappingId?: string | null,
    details?: Prisma.InputJsonValue | null,
    graphRequestId?: string | null,
  ): Promise<string> {
    const entry = await this.prisma.azureAuditLog.create({
      data: {
        id: this.idGen.generate(),
        actorAdminId,
        targetUpn,
        operation,
        mappingId: mappingId ?? null,
        // Sanitize: never persist raw access tokens in details
        details: details ?? Prisma.JsonNull,
        graphRequestId: graphRequestId ?? null,
      },
    });
    return entry.id;
  }
}
