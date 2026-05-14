import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { PrismaModule } from '../prisma/prisma.module';
import { SettingModule } from '../setting/setting.module';
import { JiraController } from './jira.controller';
import { JiraEmployeeController } from './jira-employee.controller';
import { JiraService } from './jira.service';
import { JiraHttpClient } from './jira-http.client';

@Module({
  imports: [
    // axios timeouts and headers are set per-call in JiraHttpClient. The
    // default registration here is intentionally minimal — `request()`
    // builds the full config (auth, timeout, validateStatus) at call time.
    HttpModule.register({}),
    PrismaModule,
    SettingModule,
  ],
  controllers: [JiraController, JiraEmployeeController],
  providers: [JiraService, JiraHttpClient],
})
export class JiraModule {}
