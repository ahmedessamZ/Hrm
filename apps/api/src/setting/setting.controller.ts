import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AdminGuard } from '../common/guards/admin.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../rbac/constants/permissions';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { UpdateSettingsSchema } from '@hrm/dto';
import type { UpdateSettingsDto } from '@hrm/dto';
import { SettingService } from './setting.service';
import {
  UploadLogoVariantSchema,
  type UploadLogoVariant,
} from './dto/upload-logo.dto';

const LOGO_MAX_BYTES = 2 * 1024 * 1024;

@Controller('admin/settings')
@UseGuards(AdminGuard, PermissionsGuard)
export class SettingController {
  constructor(private readonly settings: SettingService) {}

  @Get()
  @Permissions(PERMISSIONS.SETTINGS_VIEW)
  async getAll() {
    const data = await this.settings.getAll();
    return { messageKey: 'setting.retrieved', data };
  }

  @Patch()
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.SETTINGS_UPDATE)
  async bulkUpdate(
    @Body(new ZodValidationPipe(UpdateSettingsSchema)) dto: UpdateSettingsDto,
  ) {
    const data = await this.settings.bulkUpdate(dto);
    return { messageKey: 'setting.updated', data };
  }

  @Post('logo')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: LOGO_MAX_BYTES } }))
  @Permissions(PERMISSIONS.SETTINGS_UPDATE)
  async uploadLogo(
    @Body('variant', new ZodValidationPipe(UploadLogoVariantSchema)) variant: UploadLogoVariant,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new BadRequestException({
        messageKey: 'validation.failed',
        errors:  { file: ['File is required'] },
      });
    }
    const data = await this.settings.uploadLogo(variant, file);
    return { messageKey: 'setting.logo_uploaded', data };
  }

  @Delete('logo/:variant')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(PERMISSIONS.SETTINGS_UPDATE)
  async deleteLogo(
    @Param('variant', new ZodValidationPipe(UploadLogoVariantSchema)) variant: UploadLogoVariant,
  ) {
    await this.settings.deleteLogo(variant);
  }
}
