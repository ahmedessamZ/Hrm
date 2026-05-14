import { BadRequestException, Body, Controller, Get, Logger, Patch, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../rbac/constants/permissions';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { UpdateAzureSettingsSchema } from '@hrm/dto';
import type { UpdateAzureSettingsDto } from '@hrm/dto';
import { AzureSettingsService } from '../services/azure-settings.service';
import { AzureGraphService } from '../services/azure-graph.service';

@Controller('admin/azure')
@UseGuards(AdminGuard, PermissionsGuard)
export class AzureSettingsController {
  private readonly logger = new Logger(AzureSettingsController.name);

  constructor(
    private readonly settingsService: AzureSettingsService,
    private readonly graphService: AzureGraphService,
  ) {}

  @Get('settings')
  @Permissions(PERMISSIONS.SETTINGS_VIEW)
  async getSettings() {
    const data = await this.settingsService.getMaskedSettings();
    return { messageKey: 'azure.settings_retrieved', data };
  }

  @Patch('settings')
  @Permissions(PERMISSIONS.SETTINGS_UPDATE)
  async saveSettings(
    @Body(new ZodValidationPipe(UpdateAzureSettingsSchema)) dto: UpdateAzureSettingsDto,
  ) {
    await this.settingsService.saveAzureSettings(dto);
    const data = await this.settingsService.getMaskedSettings();
    return { messageKey: 'azure.settings_saved', data };
  }

  @Post('test-connection')
  @Permissions(PERMISSIONS.SETTINGS_UPDATE)
  async testConnection() {
    try {
      const tenantName = await this.graphService.testConnection();
      await this.settingsService.markSsoEnabled();
      return {
        messageKey: 'azure.test_connection_success',
        messageArgs: { tenantName },
        data: { connected: true, tenantName, testedAt: new Date().toISOString() },
      };
    } catch (err: unknown) {
      const graphErr = err as { statusCode?: number; code?: string; message?: string };
      this.logger.warn(`Azure test-connection failed: ${graphErr.message ?? String(err)}`);

      if (graphErr.statusCode === 401 || graphErr.code === 'InvalidAuthenticationToken') {
        throw new BadRequestException({ messageKey: 'azure.test_connection_auth_failed' });
      }
      if (graphErr.statusCode === 403) {
        throw new BadRequestException({ messageKey: 'azure.test_connection_scope_error' });
      }
      if (graphErr.statusCode === 429) {
        throw new BadRequestException({ messageKey: 'azure.test_connection_throttled' });
      }
      throw new BadRequestException({ messageKey: 'azure.test_connection_network_error' });
    }
  }
}
