import { Controller, Get, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService, type AdminProfile, type EmployeeProfile } from '../services/auth.service';
import { TokenService } from '../services/token.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { AdminGuard } from '../../common/guards/admin.guard';
import type { AuthUser } from '../interfaces/auth-user.interface';

// Return types are pre-interceptor shapes — ResponseInterceptor adds { status, message, data }.
// JwtAuthGuard runs globally (APP_GUARD in AppModule) — no @UseGuards needed on protected routes.
// Use @Public() only to opt out of auth.
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly tokenService: TokenService,
  ) {}

  // ── Admin refresh / logout ────────────────────────────────────────────────

  @Post('admin/refresh')
  @Public()
  @Throttle({ global: { ttl: 60_000, limit: 20 } })
  async adminRefresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ messageKey: string; data: null }> {
    const cookieValue = req.cookies?.['hrm_admin_refresh_token'] as string | undefined;
    const { pair, userId, userType } = await this.tokenService.rotateRefreshToken(cookieValue ?? '');
    // Refuse to issue an admin JWT if the refresh row is actually for an employee.
    if (userType !== 'admin') throw new UnauthorizedException({ messageKey: 'auth.invalid_refresh_token' });
    const newAccessToken = this.tokenService.generateAccessToken(userId, 'admin');
    this.tokenService.setAuthCookies(res, newAccessToken, `${pair.selector}.${pair.rawToken}`, 'admin');
    return { messageKey: 'auth.token_refreshed', data: null };
  }

  @Post('admin/logout')
  @Public()
  async adminLogout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ messageKey: string; data: null }> {
    const cookieValue = req.cookies?.['hrm_admin_refresh_token'] as string | undefined;
    if (cookieValue) await this.tokenService.revokeRefreshToken(cookieValue);
    this.tokenService.clearAuthCookies(res, 'admin');
    return { messageKey: 'auth.logout_successful', data: null };
  }

  // ── Employee refresh / logout ─────────────────────────────────────────────

  @Post('employee/refresh')
  @Public()
  @Throttle({ global: { ttl: 60_000, limit: 20 } })
  async employeeRefresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ messageKey: string; data: null }> {
    const cookieValue = req.cookies?.['hrm_employee_refresh_token'] as string | undefined;
    const { pair, userId, userType } = await this.tokenService.rotateRefreshToken(cookieValue ?? '');
    if (userType !== 'employee') throw new UnauthorizedException({ messageKey: 'auth.invalid_refresh_token' });
    const newAccessToken = this.tokenService.generateAccessToken(userId, 'employee');
    this.tokenService.setAuthCookies(res, newAccessToken, `${pair.selector}.${pair.rawToken}`, 'employee');
    return { messageKey: 'auth.token_refreshed', data: null };
  }

  @Post('employee/logout')
  @Public()
  async employeeLogout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ messageKey: string; data: null }> {
    const cookieValue = req.cookies?.['hrm_employee_refresh_token'] as string | undefined;
    if (cookieValue) await this.tokenService.revokeRefreshToken(cookieValue);
    this.tokenService.clearAuthCookies(res, 'employee');
    return { messageKey: 'auth.logout_successful', data: null };
  }

  // ── Profile ───────────────────────────────────────────────────────────────

  @Get('admin/me')
  @UseGuards(AdminGuard)
  async adminMe(
    @CurrentUser() user: AuthUser,
  ): Promise<{ messageKey: string; data: AdminProfile | EmployeeProfile }> {
    const profile = await this.authService.getMe(user);
    return { messageKey: 'common.operation_successful', data: profile };
  }
}
