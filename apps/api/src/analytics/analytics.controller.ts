import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { AnalyticsService } from './analytics.service';

@Controller('admin/analytics')
@UseGuards(AdminGuard, PermissionsGuard)
@Permissions(PERMISSIONS.REPORTS_VIEW)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  async getOverview() {
    return { messageKey: 'analytics.overview_retrieved', data: await this.analyticsService.getOverview() };
  }
}
