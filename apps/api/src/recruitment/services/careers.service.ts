import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { StorageService } from '../../storage/storage.service';
import { PublicCareersQueryDto, PublicApplyDto } from '@hrm/dto';
import { StageChangedEvent } from './recruitment-email.service';
import { JobStageService } from './job-stage.service';

@Injectable()
export class CareersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly eventEmitter: EventEmitter2,
    private readonly jobStageService: JobStageService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async listOpen(query: PublicCareersQueryDto) {
    const { search, department_id, category_id, work_type, experience_level, page, per_page } =
      query;
    const skip = (page - 1) * per_page;
    const now = new Date();

    const where: Prisma.JobOpeningWhereInput = {
      status: 'open',
      startDate: { lte: now },
      endDate: { gte: now },
      deletedAt: null,
    };

    if (search) where.title = { contains: search, mode: 'insensitive' };
    if (department_id) where.departmentId = department_id;
    if (category_id) where.jobCategoryId = category_id;
    if (work_type) where.workType = work_type;
    if (experience_level) where.experienceLevel = experience_level;

    const [total, items] = await Promise.all([
      this.prisma.jobOpening.count({ where }),
      this.prisma.jobOpening.findMany({
        where,
        skip,
        take: per_page,
        orderBy: { createdAt: 'desc' },
        include: { department: true, category: true, _count: { select: { applications: true } } },
      }),
    ]);

    return {
      data: items,
      meta: { page, limit: per_page, total, totalPages: Math.ceil(total / per_page) },
    };
  }

  async findOpenBySlug(slug: string) {
    const now = new Date();
    const job = await this.prisma.jobOpening.findFirst({
      where: { slug, status: 'open', deletedAt: null, startDate: { lte: now }, endDate: { gte: now } },
      include: {
        department: true,
        position: true,
        category: true,
        customQuestions: {
          include: { customQuestion: true },
          orderBy: { order: 'asc' },
        },
      },
    });
    if (!job) throw new NotFoundException('Job not found or no longer accepting applications');
    return job;
  }

  // reCAPTCHA: deferred to M14
  async apply(slug: string, dto: PublicApplyDto, cvFile?: Express.Multer.File) {
    const job = await this.findOpenBySlug(slug);

    const oneHourAgo = new Date(Date.now() - 3_600_000);
    const recentCount = await this.prisma.jobApplication.count({
      where: {
        applicantEmail: dto.applicant_email,
        appliedAt: { gte: oneHourAgo },
      },
    });
    if (recentCount >= 5) {
      throw new ThrottlerException(
        'You have submitted too many applications. Please try again later.',
      );
    }

    const requiredQuestions = job.customQuestions.filter((jcq) => jcq.customQuestion.isRequired);
    const answeredIds = new Set((dto.answers ?? []).map((a) => a.question_id));
    const missing = requiredQuestions
      .filter((jcq) => !answeredIds.has(jcq.customQuestionId))
      .map((jcq) => jcq.customQuestion.questionText);

    if (missing.length > 0) {
      throw new UnprocessableEntityException(
        `Missing required answers for: ${missing.join(', ')}`,
      );
    }

    let cvFileId: string | undefined;
    if (cvFile) {
      const stored = await this.storageService.upload(
        cvFile.buffer,
        cvFile.mimetype,
        'cvs',
        cvFile.originalname,
      );
      cvFileId = stored.id;
    }

    const stage = await this.jobStageService.resolveDefaultStage();

    const application = await this.prisma.$transaction(async (tx) => {
      const app = await tx.jobApplication.create({
        data: {
          id:                this.idGen.generate(),
          jobOpeningId:      job.id,
          jobStageId:        stage.id,
          firstName:         dto.first_name,
          lastName:          dto.last_name,
          applicantEmail:    dto.applicant_email,
          applicantPhone:    dto.applicant_phone,
          linkedinUrl:       dto.linkedin_url,
          coverLetter:       dto.cover_letter,
          yearsOfExperience: dto.years_of_experience ?? 0,
          cvFileId,
        },
      });

      const answers: { question_id: string; answer: string }[] = dto.answers ?? [];
      if (answers.length > 0) {
        await tx.jobApplicationAnswer.createMany({
          data: answers.map((a) => ({
            id:               this.idGen.generate(),
            jobApplicationId: app.id,
            customQuestionId: a.question_id,
            answerText:       a.answer,
          })),
        });
      }

      return app;
    });

    if (stage.sendEmail && stage.emailSubject && stage.emailBody) {
      const event: StageChangedEvent = {
        applicationId: application.id,
        applicantEmail: dto.applicant_email,
        applicantName:  `${dto.first_name} ${dto.last_name}`,
        jobTitle:       job.title,
        stageName:      stage.name,
        emailSubject:   stage.emailSubject,
        emailBody:      stage.emailBody,
      };
      this.eventEmitter.emit('recruitment.stage_changed', event);
    }

    return { id: application.id, applied_at: application.appliedAt };
  }
}
