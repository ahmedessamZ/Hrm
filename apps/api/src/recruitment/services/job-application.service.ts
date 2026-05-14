import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { StorageService } from '../../storage/storage.service';
import { CreateApplicationDto } from '@hrm/dto';
import { ApplicationQueryDto } from '@hrm/dto';
import { MoveApplicationStageDto } from '@hrm/dto';
import { UpdateApplicationStatusDto } from '@hrm/dto';
import { CreateApplicationNoteDto } from '@hrm/dto';
import { StageChangedEvent } from './recruitment-email.service';
import { JobStageService } from './job-stage.service';
import { serializeApplicationList } from '../serializers/job-application-list.serializer';
import { ApplicationStatus, Prisma } from '@prisma/client';

const APPLICATION_INCLUDE = {
  jobOpening: true,
  stage: true,
  cvFile: true,
  answers: { include: { customQuestion: true } },
  notes: { include: { admin: true } },
} as const;

function toDbStatus(status: string): ApplicationStatus {
  return status === 'new' ? ApplicationStatus.new_status : (status as ApplicationStatus);
}

@Injectable()
export class JobApplicationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
    private readonly storageService: StorageService,
    private readonly jobStageService: JobStageService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async listAll(query: ApplicationQueryDto) {
    const { search, job_id, stage_id, status, sort_by, sort_order, page, per_page } = query;
    const skip = (page - 1) * per_page;

    const where: Prisma.JobApplicationWhereInput = {};
    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { applicantEmail: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (job_id) where.jobOpeningId = job_id;
    if (stage_id) where.jobStageId = stage_id;
    if (status) where.status = toDbStatus(status);

    const sortField = sort_by === 'first_name' ? 'firstName'
      : sort_by === 'last_name' ? 'lastName'
      : 'appliedAt';

    const [total, items] = await Promise.all([
      this.prisma.jobApplication.count({ where }),
      this.prisma.jobApplication.findMany({
        where,
        skip,
        take: per_page,
        orderBy: { [sortField]: sort_order },
        include: { jobOpening: true, stage: true },
      }),
    ]);

    return {
      messageKey: 'recruitment.applications_retrieved',
      data: items.map(serializeApplicationList),
      meta: { page, limit: per_page, total, totalPages: Math.ceil(total / per_page) },
    };
  }

  async listByJob(jobId: string, query: ApplicationQueryDto) {
    const job = await this.prisma.jobOpening.findFirst({
      where: { id: jobId, deletedAt: null },
    });
    if (!job) throw new NotFoundException({ messageKey: 'recruitment.opening_not_found' });

    return this.listAll({ ...query, job_id: jobId });
  }

  async findById(id: string) {
    const app = await this.prisma.jobApplication.findUnique({
      where: { id },
      include: APPLICATION_INCLUDE,
    });
    if (!app) throw new NotFoundException('Application not found');
    return app;
  }

  private async validateRequiredAnswers(
    jobId: string,
    answers: { question_id: string; answer: string }[],
  ) {
    const requiredQuestions = await this.prisma.jobCustomQuestion.findMany({
      where: { jobOpeningId: jobId },
      include: { customQuestion: true },
    });

    const answeredIds = new Set(answers.map((a) => a.question_id));
    const missing = requiredQuestions
      .filter((jcq) => jcq.customQuestion.isRequired && !answeredIds.has(jcq.customQuestionId))
      .map((jcq) => jcq.customQuestion.questionText);

    if (missing.length > 0) {
      throw new UnprocessableEntityException(
        `Missing required answers for: ${missing.join(', ')}`,
      );
    }
  }

  async create(dto: CreateApplicationDto, adminId?: string, cvFile?: Express.Multer.File) {
    const job = await this.prisma.jobOpening.findFirst({
      where: { id: dto.job_opening_id, deletedAt: null },
    });
    if (!job) throw new NotFoundException({ messageKey: 'recruitment.opening_not_found' });

    await this.validateRequiredAnswers(dto.job_opening_id, dto.answers ?? []);

    const stage = await this.jobStageService.resolveDefaultStage();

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

    const application = await this.prisma.$transaction(async (tx) => {
      const app = await tx.jobApplication.create({
        data: {
          id:                this.idGen.generate(),
          jobOpeningId:      dto.job_opening_id,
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
        include: APPLICATION_INCLUDE,
      });

      if (dto.answers?.length) {
        await tx.jobApplicationAnswer.createMany({
          data: dto.answers.map((a) => ({
            id:               this.idGen.generate(),
            jobApplicationId: app.id,
            customQuestionId: a.question_id,
            answerText:       a.answer,
          })),
        });
        return tx.jobApplication.findUniqueOrThrow({
          where: { id: app.id },
          include: APPLICATION_INCLUDE,
        });
      }

      return app;
    });

    if (stage.sendEmail && stage.emailSubject && stage.emailBody) {
      const event: StageChangedEvent = {
        applicationId: application.id,
        applicantEmail: dto.applicant_email,
        applicantName:  `${dto.first_name} ${dto.last_name}`,
        jobTitle:       application.jobOpening.title,
        stageName:      stage.name,
        emailSubject:   stage.emailSubject,
        emailBody:      stage.emailBody,
      };
      this.eventEmitter.emit('recruitment.stage_changed', event);
    }

    return application;
  }

  async moveStage(id: string, dto: MoveApplicationStageDto) {
    const app = await this.findById(id);

    const newStage = await this.prisma.jobStage.findUnique({ where: { id: dto.stage_id } });
    if (!newStage) throw new NotFoundException({ messageKey: 'recruitment.stage_not_found' });

    const updated = await this.prisma.jobApplication.update({
      where: { id },
      data: { jobStageId: dto.stage_id },
      include: APPLICATION_INCLUDE,
    });

    if (
      dto.send_email !== false &&
      newStage.sendEmail &&
      newStage.emailSubject &&
      newStage.emailBody
    ) {
      const event: StageChangedEvent = {
        applicationId: id,
        applicantEmail: app.applicantEmail,
        applicantName:  `${app.firstName} ${app.lastName}`,
        jobTitle:       app.jobOpening.title,
        stageName:      newStage.name,
        emailSubject:   newStage.emailSubject,
        emailBody:      newStage.emailBody,
      };
      this.eventEmitter.emit('recruitment.stage_changed', event);
    }

    return updated;
  }

  async updateStatus(id: string, dto: UpdateApplicationStatusDto) {
    await this.findById(id);
    return this.prisma.jobApplication.update({
      where: { id },
      data: { status: toDbStatus(dto.status) },
      include: APPLICATION_INCLUDE,
    });
  }

  async addNote(id: string, dto: CreateApplicationNoteDto, adminId: string) {
    await this.findById(id);
    return this.prisma.jobApplicationNote.create({
      data: {
        id:               this.idGen.generate(),
        jobApplicationId: id,
        adminId,
        note:             dto.note,
        isInternal:       dto.is_internal ?? true,
      },
      include: { admin: true },
    });
  }
}
