import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { MailModule } from '../mail/mail.module';
import { JobStageController } from './controllers/job-stage.controller';
import { JobCategoryController } from './controllers/job-category.controller';
import { CustomQuestionController } from './controllers/custom-question.controller';
import { JobOpeningController } from './controllers/job-opening.controller';
import { JobApplicationController } from './controllers/job-application.controller';
import { CareersController } from './controllers/careers.controller';
import { JobStageService } from './services/job-stage.service';
import { JobCategoryService } from './services/job-category.service';
import { CustomQuestionService } from './services/custom-question.service';
import { JobOpeningService } from './services/job-opening.service';
import { JobApplicationService } from './services/job-application.service';
import { RecruitmentEmailService } from './services/recruitment-email.service';
import { CareersService } from './services/careers.service';

@Module({
  imports: [PrismaModule, StorageModule, MailModule],
  controllers: [
    JobStageController,
    JobCategoryController,
    CustomQuestionController,
    JobOpeningController,
    JobApplicationController,
    CareersController,
  ],
  providers: [
    JobStageService,
    JobCategoryService,
    CustomQuestionService,
    JobOpeningService,
    JobApplicationService,
    RecruitmentEmailService,
    CareersService,
  ],
})
export class RecruitmentModule {}
