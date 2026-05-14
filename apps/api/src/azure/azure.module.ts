import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { IdModule } from '../common/id/id.module';
import { AuthModule } from '../auth/auth.module';
import { TokenBlacklistService } from './services/token-blacklist.service';
import { AzureSettingsService } from './services/azure-settings.service';
import { AzureGraphService } from './services/azure-graph.service';
import { AzureAuditService } from './services/azure-audit.service';
import { AzureUserService } from './services/azure-user.service';
import { AzureAuthController } from './controllers/azure-auth.controller';
import { AzureSettingsController } from './controllers/azure-settings.controller';
import { AzureUsersController } from './controllers/azure-users.controller';
import { TOKEN_BLACKLIST_SERVICE } from '../common/guards/jwt-auth.guard';

@Global()
@Module({
  imports: [PrismaModule, IdModule, AuthModule],
  controllers: [AzureAuthController, AzureSettingsController, AzureUsersController],
  providers: [
    TokenBlacklistService,
    AzureSettingsService,
    AzureGraphService,
    AzureAuditService,
    AzureUserService,
    // String-token alias so JwtAuthGuard (in CommonModule) can inject without circular dep
    { provide: TOKEN_BLACKLIST_SERVICE, useExisting: TokenBlacklistService },
  ],
  exports: [
    TokenBlacklistService,
    AzureSettingsService,
    AzureGraphService,
    AzureAuditService,
    AzureUserService,
    TOKEN_BLACKLIST_SERVICE,
  ],
})
export class AzureModule {}
