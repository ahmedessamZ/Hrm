import {
  Controller,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { EmployeeGuard } from '../common/guards/employee.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { QrCheckInSchema, QrCheckInDto } from '@hrm/dto';
import { QrCodeService } from './qr-code.service';

@Controller('employee/attendance')
@UseGuards(EmployeeGuard)
export class QrAttendanceController {
  constructor(private readonly qrCodeService: QrCodeService) {}

  @Post('qr-check-in')
  @HttpCode(HttpStatus.OK)
  @Throttle({ auth: { limit: 5, ttl: 60_000 } })
  async checkIn(
    @CurrentUser('id') employeeId: string,
    @Body(new ZodValidationPipe(QrCheckInSchema)) dto: QrCheckInDto,
  ) {
    const data = await this.qrCodeService.validateAndCheckIn(dto.code, employeeId);
    return { message: 'Check-in recorded', data };
  }
}
