import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { RbacModule } from '../rbac/rbac.module';
import { TimeModule } from '../common/time/time.module';
import { WorkPlanService } from './work-plan.service';
import { WorkPlanController } from './work-plan.controller';

@Module({
  imports: [PrismaModule, RbacModule, TimeModule],
  controllers: [WorkPlanController],
  providers: [WorkPlanService],
  exports: [WorkPlanService],
})
export class WorkPlanModule {}
