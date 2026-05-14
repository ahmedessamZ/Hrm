import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { QrCodeController } from './qr-code.controller';
import { QrAttendanceController } from './qr-attendance.controller';
import { QrCodeService } from './qr-code.service';

@Module({
  imports: [AttendanceModule],
  controllers: [QrCodeController, QrAttendanceController],
  providers: [QrCodeService],
})
export class QrCodeModule {}
