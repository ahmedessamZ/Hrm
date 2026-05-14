import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import {
  JiraIssueKeySchema,
  QueryJiraTasksSchema,
  UpdateJiraTaskStatusSchema,
  type QueryJiraTasksDto,
  type UpdateJiraTaskStatusDto,
} from '@hrm/dto';
import type { JiraTaskDetail, JiraTaskListItem, JiraTaskListMeta } from '@hrm/types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { EmployeeGuard } from '../common/guards/employee.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { JiraService } from './jira.service';

@Controller('employee/jira/tasks')
@UseGuards(EmployeeGuard)
export class JiraEmployeeController {
  constructor(private readonly service: JiraService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(QueryJiraTasksSchema)) filters: QueryJiraTasksDto,
  ): Promise<{ message: string; data: JiraTaskListItem[]; meta: JiraTaskListMeta }> {
    const { items, nextPageToken } = await this.service.listTasks(user.id, filters);
    return {
      message: 'Jira tasks retrieved',
      data: items,
      meta: { limit: filters.limit ?? 20, next_page_token: nextPageToken },
    };
  }

  @Get(':issueKey')
  async detail(
    @Param('issueKey', new ZodValidationPipe(JiraIssueKeySchema)) issueKey: string,
  ): Promise<{ message: string; data: JiraTaskDetail }> {
    const data = await this.service.getTaskDetailForEmployee(issueKey);
    return { message: 'Jira task retrieved', data };
  }

  @Patch(':issueKey/status')
  async updateStatus(
    @Param('issueKey', new ZodValidationPipe(JiraIssueKeySchema)) issueKey: string,
    @Body(new ZodValidationPipe(UpdateJiraTaskStatusSchema)) body: UpdateJiraTaskStatusDto,
  ): Promise<{ message: string; data: { issue_key: string; transition_id: string } }> {
    const data = await this.service.executeTransitionForEmployee(issueKey, body.transition_id);
    return { message: 'Jira task status updated', data };
  }
}
