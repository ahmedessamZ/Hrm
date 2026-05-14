import { Body, Controller, Post, Res, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { EmployeeLoginSchema, ForgotPasswordSchema, ResetPasswordSchema } from '@hrm/dto';
import type { EmployeeLoginDto, ForgotPasswordDto, ResetPasswordDto } from '@hrm/dto';
import { AuthService, type EmployeeProfile } from '../services/auth.service';
import { TokenService } from '../services/token.service';
import { PasswordResetService } from '../services/password-reset.service';
import { AzureSettingsService } from '../../azure/services/azure-settings.service';
import { Public } from '../../common/decorators/public.decorator';

// Return types are pre-interceptor shapes — ResponseInterceptor adds { status, message, data }.
@Controller('auth/employee')
export class EmployeeAuthController {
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
    @Body(new ZodValidationPipe(EmployeeLoginSchema)) dto: EmployeeLoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ messageKey: string; data: EmployeeProfile }> {
    const result = await this.authService.employeeLogin(dto);
    const loginMethod = await this.azureSettingsService.resolveLoginMethod(result.profile.id, 'employee');
    if (loginMethod === 'azure') {
      throw new UnauthorizedException({ messageKey: 'azure.sso_required_grace_period_expired' });
    }
    this.tokenService.setAuthCookies(res, result.accessToken, result.refreshCookieValue, 'employee');
    return { messageKey: 'auth.login_successful', data: result.profile };
  }

  @Post('forgot-password')
  @Public()
  @Throttle({ auth: { ttl: 60_000, limit: 10 } })
  async forgotPassword(
    @Body(new ZodValidationPipe(ForgotPasswordSchema)) dto: ForgotPasswordDto,
  ): Promise<{ messageKey: string; data: null }> {
    await this.passwordResetService.forgotPassword(dto.email);
    // Always return 200 regardless of whether the email exists — prevents user enumeration
    return { messageKey: 'auth.password_reset_sent', data: null };
  }

  @Post('reset-password')
  @Public()
  @Throttle({ auth: { ttl: 60_000, limit: 10 } })
  async resetPassword(
    @Body(new ZodValidationPipe(ResetPasswordSchema)) dto: ResetPasswordDto,
  ): Promise<{ messageKey: string; data: null }> {
    await this.passwordResetService.resetPassword(dto.token, dto.password);
    return { messageKey: 'auth.password_reset_successful', data: null };
  }
}
