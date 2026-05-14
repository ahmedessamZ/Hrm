import { Body, Controller, Get, Post, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AdminLoginSchema, ForgotPasswordSchema, ResetPasswordSchema } from '@hrm/dto';
import type { AdminLoginDto, ForgotPasswordDto, ResetPasswordDto } from '@hrm/dto';
import { AuthService, type AdminProfile } from '../services/auth.service';
import { TokenService } from '../services/token.service';
import { PasswordResetService } from '../services/password-reset.service';
import { AzureSettingsService } from '../../azure/services/azure-settings.service';
import { Public } from '../../common/decorators/public.decorator';
import { AdminGuard } from '../../common/guards/admin.guard';
import type { AdminListItem } from '@hrm/types';

// Return type is the pre-interceptor shape — ResponseInterceptor wraps it into
// { status, message, data } automatically. Controllers annotate what they return, not what clients see.
@Controller('auth/admin')
export class AdminAuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly tokenService: TokenService,
    private readonly passwordResetService: PasswordResetService,
    private readonly azureSettingsService: AzureSettingsService,
  ) {}

  @Post('login')
  @Public()
  @Throttle({ auth: { ttl: 60_000, limit: 10 } })
  async login(
    @Body(new ZodValidationPipe(AdminLoginSchema)) dto: AdminLoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ messageKey: string; data: AdminProfile }> {
    const result = await this.authService.adminLogin(dto);
    const loginMethod = await this.azureSettingsService.resolveLoginMethod(result.profile.id, 'admin');
    if (loginMethod === 'azure') {
      throw new UnauthorizedException({ messageKey: 'azure.sso_required_grace_period_expired' });
    }
    this.tokenService.setAuthCookies(res, result.accessToken, result.refreshCookieValue, 'admin');
    return { messageKey: 'auth.login_successful', data: result.profile };
  }

  @Post('forgot-password')
  @Public()
  @Throttle({ auth: { ttl: 60_000, limit: 10 } })
  async forgotPassword(
    @Body(new ZodValidationPipe(ForgotPasswordSchema)) dto: ForgotPasswordDto,
  ): Promise<{ messageKey: string; data: null }> {
    await this.passwordResetService.forgotPasswordAdmin(dto.email);
    return { messageKey: 'auth.password_reset_sent', data: null };
  }

  @Post('reset-password')
  @Public()
  @Throttle({ auth: { ttl: 60_000, limit: 10 } })
  async resetPassword(
    @Body(new ZodValidationPipe(ResetPasswordSchema)) dto: ResetPasswordDto,
  ): Promise<{ messageKey: string; data: null }> {
    await this.passwordResetService.resetPasswordAdmin(dto.token, dto.password);
    return { messageKey: 'auth.password_reset_successful', data: null };
  }

  @Get('admins')
  @UseGuards(AdminGuard)
  async listAdmins(): Promise<{ messageKey: string; data: AdminListItem[] }> {
    const admins = await this.authService.listAdmins();
    return { messageKey: 'auth.admins_listed', data: admins };
  }
}
