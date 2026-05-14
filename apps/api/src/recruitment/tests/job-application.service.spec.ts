import { Test, TestingModule } from '@nestjs/testing';
import { UnprocessableEntityException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JobApplicationService } from '../services/job-application.service';
import { JobStageService } from '../services/job-stage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { StorageService } from '../../storage/storage.service';

const mockPrisma = {
  jobApplication: {
    count: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  jobOpening: {
    findFirst: jest.fn(),
  },
  jobStage: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
  },
  jobCustomQuestion: {
    findMany: jest.fn(),
  },
  jobApplicationAnswer: {
    createMany: jest.fn(),
  },
  jobApplicationNote: {
    create: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockEventEmitter = { emit: jest.fn() };
const mockStorageService = { upload: jest.fn() };
const mockJobStageService = { resolveDefaultStage: jest.fn() };

const defaultStage = {
  id: 'stage-applied',
  name: 'Applied',
  isDefault: true,
  sendEmail: true,
  emailSubject: 'Application received for {{job_title}}',
  emailBody: 'Dear {{applicant_name}}, we received your application.',
  order: 1,
};

const lowestStage = {
  id: 'stage-screening',
  name: 'Screening',
  isDefault: false,
  sendEmail: false,
  emailSubject: null,
  emailBody: null,
  order: 2,
};

const baseJob = { id: 'job-id', title: 'Backend Developer', deletedAt: null };

const baseApplication = {
  id: 'app-id',
  jobOpeningId: 'job-id',
  jobStageId:   'stage-applied',
  firstName:    'John',
  lastName:     'Doe',
  applicantEmail: 'john@example.com',
  jobOpening: baseJob,
  stage: defaultStage,
  cvFile: null,
  answers: [],
  notes: [],
};

describe('JobApplicationService', () => {
  let service: JobApplicationService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobApplicationService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: IdGeneratorService, useValue: { generate: () => 'generated-id' } },
        { provide: EventEmitter2, useValue: mockEventEmitter },
        { provide: StorageService, useValue: mockStorageService },
        { provide: JobStageService, useValue: mockJobStageService },
      ],
    }).compile();

    service = module.get<JobApplicationService>(JobApplicationService);
    jest.resetAllMocks();
  });

  describe('create', () => {
    const createDto = {
      job_opening_id:      'job-id',
      first_name:          'John',
      last_name:           'Doe',
      applicant_email:     'john@example.com',
      years_of_experience: 3,
      answers:             [],
    };

    it('assigns to is_default stage when one exists', async () => {
      mockPrisma.jobOpening.findFirst.mockResolvedValue(baseJob);
      mockPrisma.jobCustomQuestion.findMany.mockResolvedValue([]);
      mockJobStageService.resolveDefaultStage.mockResolvedValue(defaultStage);
      mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(mockPrisma));
      mockPrisma.jobApplication.create.mockResolvedValue(baseApplication);

      await service.create(createDto);

      expect(mockPrisma.jobApplication.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ jobStageId: 'stage-applied' }),
        }),
      );
    });

    it('assigns to lowest-order stage when no default exists', async () => {
      mockPrisma.jobOpening.findFirst.mockResolvedValue(baseJob);
      mockPrisma.jobCustomQuestion.findMany.mockResolvedValue([]);
      mockJobStageService.resolveDefaultStage.mockResolvedValue(lowestStage);
      mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(mockPrisma));
      mockPrisma.jobApplication.create.mockResolvedValue({
        ...baseApplication,
        jobStageId: 'stage-screening',
        stage: lowestStage,
      });

      await service.create(createDto);

      expect(mockPrisma.jobApplication.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ jobStageId: 'stage-screening' }),
        }),
      );
    });

    it('throws 422 when required question has no answer', async () => {
      mockPrisma.jobOpening.findFirst.mockResolvedValue(baseJob);
      mockPrisma.jobCustomQuestion.findMany.mockResolvedValue([
        {
          customQuestionId: 'q-required',
          customQuestion: { isRequired: true, questionText: 'Why do you want to join?' },
        },
      ]);

      await expect(service.create({ ...createDto, answers: [] })).rejects.toThrow(
        UnprocessableEntityException,
      );
    });
  });

  describe('moveStage', () => {
    it('emits recruitment.stage_changed when stage has email template and send_email=true', async () => {
      const stageWithEmail = {
        id: 'stage-interview',
        name: 'Interview',
        sendEmail: true,
        emailSubject: 'Interview invite for {{job_title}}',
        emailBody: 'Dear {{applicant_name}}, you have an interview.',
      };

      mockPrisma.jobApplication.findUnique.mockResolvedValue(baseApplication);
      mockPrisma.jobStage.findUnique.mockResolvedValue(stageWithEmail);
      mockPrisma.jobApplication.update.mockResolvedValue({
        ...baseApplication,
        stage: stageWithEmail,
      });

      await service.moveStage('app-id', { stage_id: 'stage-interview', send_email: true });

      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'recruitment.stage_changed',
        expect.objectContaining({ stageName: 'Interview' }),
      );
    });

    it('does NOT emit event when stage has no email template', async () => {
      const stageNoEmail = {
        id: 'stage-screening',
        name: 'Screening',
        sendEmail: false,
        emailSubject: null,
        emailBody: null,
      };

      mockPrisma.jobApplication.findUnique.mockResolvedValue(baseApplication);
      mockPrisma.jobStage.findUnique.mockResolvedValue(stageNoEmail);
      mockPrisma.jobApplication.update.mockResolvedValue({
        ...baseApplication,
        stage: stageNoEmail,
      });

      await service.moveStage('app-id', { stage_id: 'stage-screening', send_email: true });

      expect(mockEventEmitter.emit).not.toHaveBeenCalled();
    });

    it('does NOT emit event when send_email=false', async () => {
      const stageWithEmail = {
        id: 'stage-interview',
        name: 'Interview',
        sendEmail: true,
        emailSubject: 'Interview invite',
        emailBody: 'You have an interview.',
      };

      mockPrisma.jobApplication.findUnique.mockResolvedValue(baseApplication);
      mockPrisma.jobStage.findUnique.mockResolvedValue(stageWithEmail);
      mockPrisma.jobApplication.update.mockResolvedValue({
        ...baseApplication,
        stage: stageWithEmail,
      });

      await service.moveStage('app-id', { stage_id: 'stage-interview', send_email: false });

      expect(mockEventEmitter.emit).not.toHaveBeenCalled();
    });
  });

  describe('addNote', () => {
    it('creates note linked to correct admin', async () => {
      mockPrisma.jobApplication.findUnique.mockResolvedValue(baseApplication);
      mockPrisma.jobApplicationNote.create.mockResolvedValue({
        id: 'note-id',
        note: 'Good candidate',
        isInternal: true,
        adminId: 'admin-id',
        admin: { id: 'admin-id', name: 'HR Manager' },
        createdAt: new Date(),
      });

      await service.addNote(
        'app-id',
        { note: 'Good candidate', is_internal: true },
        'admin-id',
      );

      expect(mockPrisma.jobApplicationNote.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ adminId: 'admin-id' }),
        }),
      );
    });
  });
});
