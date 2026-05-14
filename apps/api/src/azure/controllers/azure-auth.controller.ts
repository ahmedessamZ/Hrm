import { Controller, Get, Logger, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { AzureSettingsService } from '../services/azure-settings.service';
import { AzureAuditService } from '../services/azure-audit.service';
import { TokenService } from '../../auth/services/token.service';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import { UserStatus } from '@hrm/types';

const SSO_SCOPES = ['openid', 'profile', 'email', 'offline_access'];

@Controller('auth/azure')
export class AzureAuthController {
  private readonly logger = new Logger(AzureAuthController.name);

  constructor(
    private readonly settingsService: AzureSettingsService,
    private readonly auditService: AzureAuditService,
    private readonly tokenService: TokenService,
    private readonly prisma: PrismaService,
    private readonly idGen: IdGeneratorService,
  ) {}

  @Get()
  @Public()
  async redirect(@Res() res: Response): Promise<void> {
    const config = await this.settingsService.getAzureConfig();
    if (!config) {
      const frontendUrl = process.env['FRONTEND_URL'] ?? 'http://localhost:3000';
      res.redirect(`${frontendUrl}/login?error=azure.settings_not_configured`);
      return;
    }
    const msal = this.settingsService.getMsalClient(config);
    const authCodeUrl = await msal.getAuthCodeUrl({
      scopes: SSO_SCOPES,
      redirectUri: config.redirectUri,
    });
    res.redirect(authCodeUrl);
  }

  @Get('callback')
  @Public()
  async callback(@Query('code') code: string, @Res() res: Response): Promise<void> {
    const frontendUrl = process.env['FRONTEND_URL'] ?? 'http://localhost:3000';

    const config = await this.settingsService.getAzureConfig();
    if (!config || !code) {
      res.redirect(`${frontendUrl}/login?error=azure.sso_callback_failed`);
      return;
    }

    let claims: { preferred_username?: string; oid?: string; name?: string; sub?: string };
    try {
      const msal = this.settingsService.getMsalClient(config);
      const result = await msal.acquireTokenByCode({
        code,
        scopes: SSO_SCOPES,
        redirectUri: config.redirectUri,
      });
      claims = (result?.idTokenClaims ?? {}) as typeof claims;
    } catch (err) {
      this.logger.error(`MSAL token exchange failed: ${String(err)}`);
      res.redirect(`${frontendUrl}/login?error=azure.sso_callback_failed`);
      return;
    }

    const upn = claims.preferred_username ?? '';
    const azureObjectId = claims.oid ?? '';

    if (!upn || !azureObjectId) {
      res.redirect(`${frontendUrl}/login?error=azure.sso_callback_failed`);
      return;
    }

    // --- Resolve HRM user (employee first, then admin) ---
    let userId: string | null = null;
    let userType: 'admin' | 'employee' | null = null;

    // 1. Look up by azureObjectId in existing mapping
    const existingMapping = await this.prisma.azureUserMapping.findUnique({
      where: { azureObjectId },
    });

    if (existingMapping) {
      if (existingMapping.employeeId) {
        userId = existingMapping.employeeId;
        userType = 'employee';
      } else if (existingMapping.adminId) {
        userId = existingMapping.adminId;
        userType = 'admin';
      }
    }

    // 2. Fall back to email match
    if (!userId) {
      const employee = await this.prisma.employee.findFirst({
        where: { email: upn },
        select: { id: true, status: true },
      });
      if (employee) {
        userId = employee.id;
        userType = 'employee';
        // Auto-create mapping
        await this.prisma.azureUserMapping.create({
          data: {
            id: this.idGen.generate(),
            azureObjectId,
            azureUpn: upn,
            employeeId: employee.id,
          },
        });
      } else {
        const admin = await this.prisma.admin.findFirst({
          where: { email: upn },
          select: { id: true, status: true },
        });
        if (admin) {
          userId = admin.id;
          userType = 'admin';
          await this.prisma.azureUserMapping.create({
            data: {
              id: this.idGen.generate(),
              azureObjectId,
              azureUpn: upn,
              adminId: admin.id,
            },
          });
        }
      }
    }

    if (!userId || !userType) {
      await this.auditService.log(
        null,
        upn,
        'sso_login_failed_unmatched',
        null,
        { azureObjectId, upn },
      );
      res.redirect(`${frontendUrl}/login?error=azure.account_not_provisioned`);
      return;
    }

    // Check if the account is active
    const user =
      userType === 'employee'
        ? await this.prisma.employee.findUnique({ where: { id: userId }, select: { status: true } })
        : await this.prisma.admin.findUnique({ where: { id: userId }, select: { status: true } });

    if (!user || user.status !== UserStatus.Active) {
      res.redirect(`${frontendUrl}/login?error=azure.account_disabled`);
      return;
    }

    // Issue HRM session
    const accessToken = this.tokenService.generateAccessToken(userId, userType);
    const pair = this.tokenService.generateRefreshTokenPair();
    await this.tokenService.storeRefreshToken(userId, userType, pair);

    // Get mappingId for audit
    const mapping = await this.prisma.azureUserMapping.findUnique({ where: { azureObjectId } });
    await this.auditService.log(null, upn, 'sso_login_success', mapping?.id ?? null, { userType });

    this.tokenService.setAuthCookies(res, accessToken, `${pair.selector}.${pair.rawToken}`, userType);

    const dashboardPath = userType === 'employee' ? '/portal' : '/dashboard';
    res.redirect(`${frontendUrl}${dashboardPath}`);
  }

  @Get('logout')
  @Public()
  async logout(@Req() req: Request, @Res() res: Response): Promise<void> {
    const frontendUrl = process.env['FRONTEND_URL'] ?? 'http://localhost:3000';
    const config = await this.settingsService.getAzureConfig();

    // Azure SSO logout is identity-level — revoke and clear both role pairs if present.
    const adminRefresh = req.cookies?.['hrm_admin_refresh_token'] as string | undefined;
    const employeeRefresh = req.cookies?.['hrm_employee_refresh_token'] as string | undefined;
    if (adminRefresh) await this.tokenService.revokeRefreshToken(adminRefresh);
    if (employeeRefresh) await this.tokenService.revokeRefreshToken(employeeRefresh);
    this.tokenService.clearAuthCookies(res, 'admin');
    this.tokenService.clearAuthCookies(res, 'employee');

    if (config) {
      const postLogoutUri = encodeURIComponent(`${frontendUrl}/login`);
      res.redirect(
        `https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/logout?post_logout_redirect_uri=${postLogoutUri}`,
      );
    } else {
      res.redirect(`${frontendUrl}/login`);
    }
  }
}
