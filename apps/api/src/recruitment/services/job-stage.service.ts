import { Injectable, NotFoundException, ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { CreateJobStageDto } from '@hrm/dto';
import { UpdateJobStageDto } from '@hrm/dto';

@Injectable()
export class JobStageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async findAll() {
    return this.prisma.jobStage.findMany({
      orderBy: { order: 'asc' },
      include: { _count: { select: { applications: true } } },
    });
  }

  async findById(id: string) {
    const stage = await this.prisma.jobStage.findUnique({
      where: { id },
      include: { _count: { select: { applications: true } } },
    });
    if (!stage) throw new NotFoundException({ messageKey: 'recruitment.stage_not_found' });
    return stage;
  }

  async create(dto: CreateJobStageDto) {
    if (dto.is_default) {
      return this.prisma.$transaction(async (tx) => {
        await tx.jobStage.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
        return tx.jobStage.create({
          data: {
            id:           this.idGen.generate(),
            name:         dto.name,
            order:        dto.order,
            color:        dto.color,
            emailSubject: dto.email_subject,
            emailBody:    dto.email_body,
            sendEmail:    dto.send_email ?? true,
            isDefault:    true,
          },
          include: { _count: { select: { applications: true } } },
        });
      });
    }

    return this.prisma.jobStage.create({
      data: {
        id:           this.idGen.generate(),
        name:         dto.name,
        order:        dto.order,
        color:        dto.color,
        emailSubject: dto.email_subject,
        emailBody:    dto.email_body,
        sendEmail:    dto.send_email ?? true,
        isDefault:    dto.is_default ?? false,
      },
      include: { _count: { select: { applications: true } } },
    });
  }

  async update(id: string, dto: UpdateJobStageDto) {
    const existing = await this.findById(id);

    return this.prisma.$transaction(async (tx) => {
      if (dto.is_default === true && !existing.isDefault) {
        await tx.jobStage.updateMany({
          where: { isDefault: true, id: { not: id } },
          data:  { isDefault: false },
        });
      }

      if (dto.order !== undefined && dto.order !== existing.order) {
        const oldOrder = existing.order;
        const newOrder = dto.order;

        if (newOrder > oldOrder) {
          await tx.jobStage.updateMany({
            where: { order: { gt: oldOrder, lte: newOrder }, id: { not: id } },
            data:  { order: { decrement: 1 } },
          });
        } else {
          await tx.jobStage.updateMany({
            where: { order: { gte: newOrder, lt: oldOrder }, id: { not: id } },
            data:  { order: { increment: 1 } },
          });
        }
      }

      return tx.jobStage.update({
        where: { id },
        data: {
          name:         dto.name,
          order:        dto.order,
          color:        dto.color,
          emailSubject: dto.email_subject,
          emailBody:    dto.email_body,
          sendEmail:    dto.send_email,
          isDefault:    dto.is_default,
        },
        include: { _count: { select: { applications: true } } },
      });
    });
  }

  async resolveDefaultStage() {
    const defaultStage = await this.prisma.jobStage.findFirst({ where: { isDefault: true } });
    if (defaultStage) return defaultStage;
    const lowestStage = await this.prisma.jobStage.findFirst({ orderBy: { order: 'asc' } });
    if (!lowestStage) throw new UnprocessableEntityException({ messageKey: 'recruitment.no_pipeline_stages' });
    return lowestStage;
  }

  async delete(id: string) {
    const stage = await this.findById(id);
    if (stage.isDefault) {
      throw new ConflictException({ messageKey: 'recruitment.stage_default_undeletable' });
    }
    if (stage._count.applications > 0) {
      throw new ConflictException({ messageKey: 'recruitment.stage_has_applications' });
    }
    return this.prisma.jobStage.delete({ where: { id } });
  }
}
