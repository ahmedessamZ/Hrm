import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { CreateBroadcastSchema, CreateBroadcastDto } from '@hrm/dto';
import { QueryNotificationSchema, QueryNotificationDto } from '@hrm/dto';
import { NotificationBroadcastService } from './notification-broadcast.service';
import { serializeNotification } from './serializers/notification.serializer';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

@Controller('admin/notifications')
@UseGuards(AdminGuard, PermissionsGuard)
export class NotificationController {
  constructor(private readonly broadcastService: NotificationBroadcastService) {}

  @Post('broadcast')
  @Permissions(PERMISSIONS.NOTIFICATIONS_SEND)
  async broadcast(
    @Body(new ZodValidationPipe(CreateBroadcastSchema)) dto: CreateBroadcastDto,
    @CurrentUser() user: AuthUser,
  ) {
    const notification = await this.broadcastService.create(dto, user.id);
    return { messageKey: 'notification.sent', data: serializeNotification(notification) };
  }

  @Get()
  @Permissions(PERMISSIONS.NOTIFICATIONS_VIEW)
  async findAll(@Query(new ZodValidationPipe(QueryNotificationSchema)) query: QueryNotificationDto) {
    const result = await this.broadcastService.findAll(query);
    return {
      messageKey: 'notification.list_retrieved',
      data: result.data.map((n) => serializeNotification(n)),
      meta: result.meta,
    };
  }

  @Get(':id')
  @Permissions(PERMISSIONS.NOTIFICATIONS_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const notification = await this.broadcastService.findById(id);
    return { messageKey: 'notification.retrieved', data: serializeNotification(notification) };
  }
}
