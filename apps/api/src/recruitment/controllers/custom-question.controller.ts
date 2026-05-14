import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../rbac/constants/permissions';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  CreateCustomQuestionSchema,
  CreateCustomQuestionDto,
} from '@hrm/dto';
import {
  UpdateCustomQuestionSchema,
  UpdateCustomQuestionDto,
} from '@hrm/dto';
import { CustomQuestionService } from '../services/custom-question.service';
import { serializeCustomQuestion } from '../serializers/custom-question.serializer';

@Controller('admin/recruitment/questions')
@UseGuards(AdminGuard, PermissionsGuard)
export class CustomQuestionController {
  constructor(private readonly customQuestionService: CustomQuestionService) {}

  @Get()
  @Permissions(PERMISSIONS.RECRUITMENT_VIEW)
  async findAll() {
    const questions = await this.customQuestionService.findAll();
    return questions.map(serializeCustomQuestion);
  }

  @Post()
  @Permissions(PERMISSIONS.RECRUITMENT_CREATE)
  async create(
    @Body(new ZodValidationPipe(CreateCustomQuestionSchema)) dto: CreateCustomQuestionDto,
  ) {
    const question = await this.customQuestionService.create(dto);
    return serializeCustomQuestion(question);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const question = await this.customQuestionService.findById(id);
    return serializeCustomQuestion(question);
  }

  @Put(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_UPDATE)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateCustomQuestionSchema)) dto: UpdateCustomQuestionDto,
  ) {
    const question = await this.customQuestionService.update(id, dto);
    return serializeCustomQuestion(question);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.RECRUITMENT_DELETE)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.customQuestionService.delete(id);
    return { messageKey: 'recruitment.question_deleted' };
  }
}
