import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/id/id-generator.service';
import { File } from '@prisma/client';

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async create(data: {
    originalName: string;
    mimeType: string;
    size: number;
    disk: string;
    path: string;
    collection: string;
  }): Promise<File> {
    return this.prisma.file.create({ data: { id: this.idGen.generate(), ...data } });
  }

  async findById(id: string): Promise<File | null> {
    return this.prisma.file.findUnique({ where: { id } });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.file.delete({ where: { id } }).catch(() => {
      // Already deleted — ignore
    });
  }
}
