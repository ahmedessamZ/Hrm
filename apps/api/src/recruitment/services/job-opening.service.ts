import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { CreateJobOpeningDto } from '@hrm/dto';
import { UpdateJobOpeningDto } from '@hrm/dto';
import { JobOpeningQueryDto } from '@hrm/dto';
import { JobStatus, WorkType, WorkMode, ExperienceLevel, Prisma } from '@prisma/client';

const ALLOWED_TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  draft:    ['open'],
  open:     ['closed'],
  closed:   ['open', 'archived'],
  archived: [],
};

const JOB_OPENING_INCLUDE = {
  department: true,
  position: true,
  category: true,
  creator: true,
  customQuestions: { include: { customQuestion: true } },
  _count: { select: { applications: true } },
} as const;

@Injectable()
export class JobOpeningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async generateSlug(title: string, excludeId?: string): Promise<string> {
    const base = title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');

    const existing = await this.prisma.jobOpening.findMany({
      where: {
        slug: { startsWith: base },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { slug: true },
    });

    if (existing.length === 0) return base;

    const slugs = new Set(existing.map((j) => j.slug));
    if (!slugs.has(base)) return base;

    let suffix = 2;
    while (slugs.has(`${base}-${suffix}`)) {
      suffix++;
    }
    return `${base}-${suffix}`;
  }

  async list(query: JobOpeningQueryDto) {
    const { search, department_id, category_id, status, work_type, experience_level,
            sort_by, sort_order, page, per_page } = query;
    const skip = (page - 1) * per_page;

    const where: Prisma.JobOpeningWhereInput = { deletedAt: null };
    if (search) where.title = { contains: search, mode: 'insensitive' };
    if (department_id) where.departmentId = department_id;
    if (category_id) where.jobCategoryId = category_id;
    if (status) where.status = status;
    if (work_type) where.workType = work_type;
    if (experience_level) where.experienceLevel = experience_level;

    const sortField = sort_by === 'created_at' ? 'createdAt'
      : sort_by === 'start_date' ? 'startDate'
      : sort_by === 'end_date' ? 'endDate'
      : 'title';

    const [total, items] = await Promise.all([
      this.prisma.jobOpening.count({ where }),
      this.prisma.jobOpening.findMany({
        where,
        skip,
        take: per_page,
        orderBy: { [sortField]: sort_order },
        include: {
          department: true,
          category: true,
          _count: { select: { applications: true } },
        },
      }),
    ]);

    return {
      data: items,
      meta: { page, limit: per_page, total, totalPages: Math.ceil(total / per_page) },
    };
  }

  async create(dto: CreateJobOpeningDto, adminId: string) {
    const [dept, pos] = await Promise.all([
      this.prisma.department.findFirst({ where: { id: dto.department_id, deletedAt: null } }),
      this.prisma.position.findFirst({ where: { id: dto.position_id, deletedAt: null } }),
    ]);
    if (!dept) throw new NotFoundException({ messageKey: 'department.not_found' });
    if (!pos) throw new NotFoundException({ messageKey: 'position.not_found' });

    if (dto.job_category_id) {
      const cat = await this.prisma.jobCategory.findUnique({ where: { id: dto.job_category_id } });
      if (!cat) throw new NotFoundException('Job category not found');
    }

    const slug = await this.generateSlug(dto.title);

    return this.prisma.$transaction(async (tx) => {
      const job = await tx.jobOpening.create({
        data: {
          id:               this.idGen.generate(),
          title:            dto.title,
          slug,
          departmentId:     dto.department_id,
          positionId:       dto.position_id,
          jobCategoryId:    dto.job_category_id,
          workType:         dto.work_type as WorkType,
          workMode:         dto.work_mode as WorkMode | undefined,
          experienceLevel:  dto.experience_level as ExperienceLevel,
          shortDescription: dto.short_description,
          longDescription:  dto.long_description,
          requirements:     dto.requirements,
          benefits:         dto.benefits,
          startDate:        new Date(dto.start_date),
          endDate:          dto.end_date ? new Date(dto.end_date) : undefined,
          createdBy:        adminId,
        },
        include: JOB_OPENING_INCLUDE,
      });

      if (dto.custom_question_ids?.length) {
        await tx.jobCustomQuestion.createMany({
          data: dto.custom_question_ids.map((qId, index) => ({
            id:               this.idGen.generate(),
            jobOpeningId:     job.id,
            customQuestionId: qId,
            order:            index + 1,
          })),
        });
        return tx.jobOpening.findUniqueOrThrow({ where: { id: job.id }, include: JOB_OPENING_INCLUDE });
      }

      return job;
    });
  }

  async findById(id: string) {
    const job = await this.prisma.jobOpening.findFirst({
      where: { id, deletedAt: null },
      include: JOB_OPENING_INCLUDE,
    });
    if (!job) throw new NotFoundException({ messageKey: 'recruitment.opening_not_found' });
    return job;
  }

  async update(id: string, dto: UpdateJobOpeningDto) {
    const existing = await this.findById(id);

    if (dto.department_id) {
      const dept = await this.prisma.department.findFirst({ where: { id: dto.department_id, deletedAt: null } });
      if (!dept) throw new NotFoundException({ messageKey: 'department.not_found' });
    }
    if (dto.position_id) {
      const pos = await this.prisma.position.findFirst({ where: { id: dto.position_id, deletedAt: null } });
      if (!pos) throw new NotFoundException({ messageKey: 'position.not_found' });
    }
    if (dto.job_category_id) {
      const cat = await this.prisma.jobCategory.findUnique({ where: { id: dto.job_category_id } });
      if (!cat) throw new NotFoundException('Job category not found');
    }

    if (dto.status && dto.status !== existing.status) {
      const allowed = ALLOWED_TRANSITIONS[existing.status];
      if (!allowed.includes(dto.status as JobStatus)) {
        throw new BadRequestException(
          `Cannot transition from '${existing.status}' to '${dto.status}'`,
        );
      }
    }

    const slug = dto.title && dto.title !== existing.title
      ? await this.generateSlug(dto.title, id)
      : existing.slug;

    return this.prisma.$transaction(async (tx) => {
      const job = await tx.jobOpening.update({
        where: { id },
        data: {
          title:            dto.title,
          slug,
          departmentId:     dto.department_id,
          positionId:       dto.position_id,
          jobCategoryId:    dto.job_category_id,
          workType:         dto.work_type as WorkType | undefined,
          workMode:         dto.work_mode as WorkMode | undefined,
          experienceLevel:  dto.experience_level as ExperienceLevel | undefined,
          shortDescription: dto.short_description,
          longDescription:  dto.long_description,
          requirements:     dto.requirements,
          benefits:         dto.benefits,
          startDate:        dto.start_date ? new Date(dto.start_date) : undefined,
          endDate:          dto.end_date ? new Date(dto.end_date) : undefined,
          status:           dto.status as JobStatus | undefined,
        },
        include: JOB_OPENING_INCLUDE,
      });

      if (dto.custom_question_ids !== undefined) {
        await tx.jobCustomQuestion.deleteMany({ where: { jobOpeningId: id } });
        if (dto.custom_question_ids.length > 0) {
          await tx.jobCustomQuestion.createMany({
            data: dto.custom_question_ids.map((qId, index) => ({
              id:               this.idGen.generate(),
              jobOpeningId:     id,
              customQuestionId: qId,
              order:            index + 1,
            })),
          });
        }
        return tx.jobOpening.findUniqueOrThrow({ where: { id }, include: JOB_OPENING_INCLUDE });
      }

      return job;
    });
  }

  async softDelete(id: string) {
    await this.findById(id);
    return this.prisma.jobOpening.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
