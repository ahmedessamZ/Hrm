import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { SettingController } from './setting.controller';
import { SettingPublicController } from './setting-public.controller';
import { SettingService } from './setting.service';

@Module({
  imports: [PrismaModule, StorageModule],
  controllers: [SettingController, SettingPublicController],
  providers: [SettingService],
  exports: [SettingService], // M17: JiraModule depends on SettingService.getJiraConfig
})
export class SettingModule {}
