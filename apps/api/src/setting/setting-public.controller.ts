import { Controller, Get, Header } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import { SettingService } from './setting.service';

@Controller('settings')
export class SettingPublicController {
  constructor(private readonly settings: SettingService) {}

  @Get('public')
  @Public()
  @Header('Cache-Control', 'public, max-age=60')
  async getPublic() {
    const data = await this.settings.getPublic();
    return { message: 'Public settings retrieved', data };
  }
}
