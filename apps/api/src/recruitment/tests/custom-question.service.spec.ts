import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { CustomQuestionService } from '../services/custom-question.service';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { CreateCustomQuestionSchema } from '@hrm/dto';

const mockPrisma = {
  customQuestion: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  jobCustomQuestion: {
    count: jest.fn(),
  },
};

describe('CustomQuestionService', () => {
  let service: CustomQuestionService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomQuestionService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: IdGeneratorService, useValue: { generate: () => 'generated-id' } },
      ],
    }).compile();

    service = module.get<CustomQuestionService>(CustomQuestionService);
    jest.clearAllMocks();
  });

  describe('delete', () => {
    it('throws 409 when question is linked to a job', async () => {
      mockPrisma.customQuestion.findUnique.mockResolvedValue({ id: 'q-id' });
      mockPrisma.jobCustomQuestion.count.mockResolvedValue(1);

      await expect(service.delete('q-id')).rejects.toThrow(ConflictException);
    });

    it('throws 404 when question does not exist', async () => {
      mockPrisma.customQuestion.findUnique.mockResolvedValue(null);

      await expect(service.delete('missing-id')).rejects.toThrow(NotFoundException);
    });

    it('deletes successfully when not linked', async () => {
      mockPrisma.customQuestion.findUnique.mockResolvedValue({ id: 'q-id' });
      mockPrisma.jobCustomQuestion.count.mockResolvedValue(0);
      mockPrisma.customQuestion.delete.mockResolvedValue({ id: 'q-id' });

      await expect(service.delete('q-id')).resolves.toBeDefined();
    });
  });

  describe('CreateCustomQuestionSchema validation', () => {
    it('fails validation for select type without options', () => {
      const result = CreateCustomQuestionSchema.safeParse({
        question_text: 'Which option?',
        question_type: 'select',
        options: [],
      });
      expect(result.success).toBe(false);
    });

    it('fails validation for checkbox type with only 1 option', () => {
      const result = CreateCustomQuestionSchema.safeParse({
        question_text: 'Pick one',
        question_type: 'checkbox',
        options: ['Only one'],
      });
      expect(result.success).toBe(false);
    });

    it('passes validation for select type with 2+ options', () => {
      const result = CreateCustomQuestionSchema.safeParse({
        question_text: 'Which option?',
        question_type: 'select',
        options: ['Option A', 'Option B'],
      });
      expect(result.success).toBe(true);
    });

    it('passes validation for text type without options', () => {
      const result = CreateCustomQuestionSchema.safeParse({
        question_text: 'Tell us about yourself',
        question_type: 'text',
      });
      expect(result.success).toBe(true);
    });
  });
});
