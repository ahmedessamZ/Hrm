import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { EmployeeGuard } from '../common/guards/employee.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RegisterDeviceTokenSchema, RegisterDeviceTokenDto } from '@hrm/dto';
import { QueryDeviceTokenSchema, QueryDeviceTokenDto } from '@hrm/dto';
import { DeviceTokenService } from './device-token.service';
import { serializeDeviceToken } from './serializers/device-token.serializer';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { DevicePlatform } from '@prisma/client';

@Controller('employee/device-tokens')
@UseGuards(EmployeeGuard)
export class DeviceTokenController {
  constructor(private readonly deviceTokenService: DeviceTokenService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body(new ZodValidationPipe(RegisterDeviceTokenSchema)) dto: RegisterDeviceTokenDto,
    @CurrentUser() user: AuthUser,
  ) {
    const token = await this.deviceTokenService.register(user.id, dto);
    return { messageKey: 'notification.device_token_registered', data: serializeDeviceToken(token) };
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Query(new ZodValidationPipe(QueryDeviceTokenSchema)) query: QueryDeviceTokenDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.deviceTokenService.remove(user.id, query.platform as DevicePlatform);
  }
}
