import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { Prisma, QuestionType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { CreateCustomQuestionDto } from '@hrm/dto';
import { UpdateCustomQuestionDto } from '@hrm/dto';

@Injectable()
export class CustomQuestionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  async findAll() {
    return this.prisma.customQuestion.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(id: string) {
    const question = await this.prisma.customQuestion.findUnique({ where: { id } });
    if (!question) throw new NotFoundException({ messageKey: 'recruitment.question_not_found' });
    return question;
  }

  async create(dto: CreateCustomQuestionDto) {
    return this.prisma.customQuestion.create({
      data: {
        id: this.idGen.generate(),
        questionText: dto.question_text,
        questionType: dto.question_type as QuestionType,
        options:      dto.options ?? Prisma.JsonNull,
        isRequired:   dto.is_required ?? false,
      },
    });
  }

  async update(id: string, dto: UpdateCustomQuestionDto) {
    await this.findById(id);
    return this.prisma.customQuestion.update({
      where: { id },
      data: {
        questionText: dto.question_text,
        questionType: dto.question_type as QuestionType,
        options:      dto.options,
        isRequired:   dto.is_required,
        isActive:     dto.is_active,
      },
    });
  }

  async delete(id: string) {
    await this.findById(id);
    const linkedCount = await this.prisma.jobCustomQuestion.count({
      where: { customQuestionId: id },
    });
    if (linkedCount > 0) {
      throw new ConflictException({ messageKey: 'recruitment.question_in_use' });
    }
    return this.prisma.customQuestion.delete({ where: { id } });
  }
}
