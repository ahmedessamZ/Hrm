import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { EmployeeGuard } from '../common/guards/employee.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { QueryEmployeeNotificationSchema, QueryEmployeeNotificationDto } from '@hrm/dto';
import { NotificationService } from './notification.service';
import { serializeNotificationRead } from './serializers/notification-read.serializer';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

@Controller('employee/notifications')
@UseGuards(EmployeeGuard)
export class NotificationEmployeeController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get('unread-count')
  async unreadCount(@CurrentUser() user: AuthUser) {
    const count = await this.notificationService.unreadCount(user.id);
    return { messageKey: 'notification.unread_count_retrieved', data: { unread_count: count } };
  }

  @Patch('read-all')
  @HttpCode(HttpStatus.OK)
  async markAllRead(@CurrentUser() user: AuthUser) {
    await this.notificationService.markAllRead(user.id);
    return { messageKey: 'notification.all_marked_read' };
  }

  @Get()
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(QueryEmployeeNotificationSchema)) query: QueryEmployeeNotificationDto,
  ) {
    const result = await this.notificationService.findAll(user.id, query);
    return {
      messageKey: 'notification.list_retrieved',
      data: result.data.map((n) => serializeNotificationRead(n)),
      meta: result.meta,
    };
  }

  @Patch(':id/read')
  @HttpCode(HttpStatus.OK)
  async markRead(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const record = await this.notificationService.markRead(user.id, id);
    return { messageKey: 'notification.marked_read', data: serializeNotificationRead(record!) };
  }
}
