import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import {
  AcceptLanguageResolver,
  HeaderResolver,
  I18nModule,
  QueryResolver,
} from 'nestjs-i18n';
import * as path from 'path';
import { ConfigModule } from './config/config.module';
import { CommonModule } from './common/common.module';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { RbacModule } from './rbac/rbac.module';
import { StorageModule } from './storage/storage.module';
import { MailModule } from './mail/mail.module';
import { EmployeeModule } from './employee/employee.module';
import { ProfileModule } from './profile/profile.module';
import { DepartmentModule } from './department/department.module';
import { PositionModule } from './position/position.module';
import { AssetModule } from './asset/asset.module';
import { AttendanceModule } from './attendance/attendance.module';
import { WorkPlanModule } from './work-plan/work-plan.module';
import { LeaveModule } from './leave/leave.module';
import { HolidayModule } from './holiday/holiday.module';
import { DocumentModule } from './document/document.module';
import { RecruitmentModule } from './recruitment/recruitment.module';
import { MedicalRecordModule } from './medical-record/medical-record.module';
import { NotificationModule } from './notification/notification.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { SettingModule } from './setting/setting.module';
import { JiraModule } from './jira/jira.module';
import { QrCodeModule } from './qr-code/qr-code.module';
import { AzureModule } from './azure/azure.module';
import { TimeModule } from './common/time/time.module';
import { IdModule } from './common/id/id.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    // Named throttlers apply to EVERY route by default — a low default on the
    // `auth` pool would silently throttle the whole API. The strict per-route
    // limit for login/forgot/reset is set via @Throttle({ auth: { limit: 5 } })
    // on those controllers, which OVERRIDES the default below for that route.
    ThrottlerModule.forRoot([
      {
        name: 'global',
        ttl: 60_000,
        limit:
          process.env.NODE_ENV === 'test'
            ? 10_000
            : Number(process.env.THROTTLER_GLOBAL_LIMIT) || 1000,
      },
      {
        name: 'auth',
        ttl: 60_000,
        limit:
          process.env.NODE_ENV === 'test'
            ? 10_000
            : Number(process.env.THROTTLER_AUTH_DEFAULT_LIMIT) || 100_000,
      },
    ]),
    ScheduleModule.forRoot(), // global singleton — required for @Cron() to initialize
    EventEmitterModule.forRoot(), // global singleton — required for @OnEvent() listeners
    // i18n — translation files in src/i18n/{en,ar}/<namespace>.json.
    // Resolution order: ?lang=ar → x-lang: ar → Accept-Language → fallback (en).
    I18nModule.forRoot({
      fallbackLanguage: 'en',
      loaderOptions: {
        path: path.join(__dirname, '/i18n/'),
        watch: process.env.NODE_ENV !== 'production',
      },
      resolvers: [
        new QueryResolver(['lang']),
        new HeaderResolver(['x-lang']),
        AcceptLanguageResolver,
      ],
      typesOutputPath: path.join(__dirname, '../src/i18n/i18n.generated.ts'),
    }),
    CommonModule,
    TimeModule,
    IdModule,
    HealthModule,
    AuthModule,
    RbacModule,
    StorageModule,
    MailModule,
    EmployeeModule,
    ProfileModule,
    PositionModule,
    DepartmentModule,
    AssetModule,
    WorkPlanModule,
    AttendanceModule,
    LeaveModule,
    HolidayModule,
    DocumentModule,
    RecruitmentModule,
    MedicalRecordModule,
    NotificationModule,
    AnalyticsModule,
    SettingModule,
    JiraModule,
    QrCodeModule,
    AzureModule,
  ],
  providers: [
    // ThrottlerGuard must be APP_GUARD so @Throttle() decorators on routes take effect
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // JwtAuthGuard must be APP_GUARD so all routes require auth by default; use @Public() to put out
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
