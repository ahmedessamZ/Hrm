import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Public } from '../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  PublicCareersQuerySchema,
  PublicCareersQueryDto,
  PublicApplySchema,
  PublicApplyDto,
} from '@hrm/dto';
import { CareersService } from '../services/careers.service';
import { serializeJobOpeningList } from '../serializers/job-opening-list.serializer';
import { serializePublicJobOpening } from '../serializers/public-job-opening.serializer';

@Controller('careers')
@Public()
export class CareersController {
  constructor(private readonly careersService: CareersService) {}

  @Get()
  async listOpen(
    @Query(new ZodValidationPipe(PublicCareersQuerySchema)) query: PublicCareersQueryDto,
  ) {
    const result = await this.careersService.listOpen(query);
    return {
      data: result.data.map(serializeJobOpeningList),
      meta: result.meta,
    };
  }

  @Get(':slug')
  async findOne(@Param('slug') slug: string) {
    const job = await this.careersService.findOpenBySlug(slug);
    return serializePublicJobOpening(job);
  }

  @Post(':slug/apply')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('cv', {
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_, file, cb) => {
        if (file.mimetype === 'application/pdf') {
          cb(null, true);
        } else {
          cb(new BadRequestException('CV must be a PDF file'), false);
        }
      },
    }),
  )
  async apply(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(PublicApplySchema)) dto: PublicApplyDto,
    @UploadedFile() cv?: Express.Multer.File,
  ) {
    return this.careersService.apply(slug, dto, cv);
  }
}
