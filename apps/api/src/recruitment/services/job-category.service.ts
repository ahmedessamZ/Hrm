import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { CreateJobCategoryDto } from '@hrm/dto';
import { UpdateJobCategoryDto } from '@hrm/dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class JobCategoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async findAll() {
    return this.prisma.jobCategory.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { jobOpenings: true } } },
    });
  }

  async findById(id: string) {
    const category = await this.prisma.jobCategory.findUnique({
      where: { id },
      include: { _count: { select: { jobOpenings: true } } },
    });
    if (!category) throw new NotFoundException({ messageKey: 'recruitment.category_not_found' });
    return category;
  }

  async create(dto: CreateJobCategoryDto) {
    try {
      return await this.prisma.jobCategory.create({
        data: {
          id:          this.idGen.generate(),
          name:        dto.name,
          description: dto.description,
          isActive:    dto.is_active ?? true,
        },
        include: { _count: { select: { jobOpenings: true } } },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException({ messageKey: 'recruitment.category_name_exists' });
      }
      throw err;
    }
  }

  async update(id: string, dto: UpdateJobCategoryDto) {
    await this.findById(id);
    try {
      return await this.prisma.jobCategory.update({
        where: { id },
        data: {
          name:        dto.name,
          description: dto.description,
          isActive:    dto.is_active,
        },
        include: { _count: { select: { jobOpenings: true } } },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException({ messageKey: 'recruitment.category_name_exists' });
      }
      throw err;
    }
  }

  async delete(id: string) {
    await this.findById(id);
    const activeJobs = await this.prisma.jobOpening.count({
      where: { jobCategoryId: id, deletedAt: null },
    });
    if (activeJobs > 0) {
      throw new ConflictException('Cannot delete a category that has active job openings');
    }
    return this.prisma.jobCategory.delete({ where: { id } });
  }
}
