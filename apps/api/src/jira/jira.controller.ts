import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { TestJiraConnectionSchema, type TestJiraConnectionDto } from '@hrm/dto';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import type { JiraConnectionTestResult } from '@hrm/types';
import { JiraService } from './jira.service';

/**
 * M17 — Admin-only Jira endpoints.
 */
@Controller('admin/jira')
@UseGuards(AdminGuard, PermissionsGuard)
@Permissions(PERMISSIONS.SETTINGS_UPDATE)
export class JiraController {
  constructor(private readonly service: JiraService) {}

  /**
   * POST /api/v1/admin/jira/test-connection
   *
   * Empty body → tests stored credentials.
   * Full body (all four fields) → tests supplied credentials WITHOUT
   * persisting them.
   * Partial body → 422 (Zod refine in TestJiraConnectionSchema).
   */
  @Post('test-connection')
  @HttpCode(HttpStatus.OK)
  async testConnection(
    @Body(new ZodValidationPipe(TestJiraConnectionSchema)) dto: TestJiraConnectionDto,
  ): Promise<{ message: string; data: JiraConnectionTestResult }> {
    const data = await this.service.testConnection(dto);
    return { message: 'Jira connection successful', data };
  }
}
