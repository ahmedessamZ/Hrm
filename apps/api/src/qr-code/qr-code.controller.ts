import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  GenerateQrCodeSchema,
  GenerateQrCodeDto,
  QueryQrCodeSchema,
  QueryQrCodeDto,
} from '@hrm/dto';
import { QrCodeService } from './qr-code.service';

@Controller('admin/qr-codes')
@UseGuards(AdminGuard, PermissionsGuard)
export class QrCodeController {
  constructor(private readonly qrCodeService: QrCodeService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.QR_CODES_GENERATE)
  async generate(
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(GenerateQrCodeSchema)) dto: GenerateQrCodeDto,
  ) {
    const data = await this.qrCodeService.generate(adminId, dto);
    return { messageKey: 'qr_code.generated', data };
  }

  @Get()
  @Permissions(PERMISSIONS.QR_CODES_VIEW)
  async findAll(@Query(new ZodValidationPipe(QueryQrCodeSchema)) query: QueryQrCodeDto) {
    const { data, meta } = await this.qrCodeService.findAll(query);
    return { messageKey: 'qr_code.list_retrieved', data, meta };
  }

  @Get(':id')
  @Permissions(PERMISSIONS.QR_CODES_VIEW)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.qrCodeService.findById(id);
    return { messageKey: 'qr_code.retrieved', data };
  }

  @Patch(':id/deactivate')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.QR_CODES_DEACTIVATE)
  async deactivate(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.qrCodeService.deactivate(id);
    return { messageKey: 'qr_code.deactivated', data };
  }
}
