import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { IdGeneratorService } from '../../common/id/id-generator.service';
import type { Response } from 'express';
import { createHash, randomBytes } from 'crypto';
import type { EnvConfig } from '../../config/env.validation';

export interface RefreshTokenPair {
  selector: string;
  rawToken: string;
  tokenHash: string;
}

@Injectable()
export class TokenService {
  private readonly isProduction: boolean;

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig>,
    private readonly idGen: IdGeneratorService,
  ) {
    this.isProduction = process.env['NODE_ENV'] === 'production';
  }

  private parseCookie(value: string): { selector: string; rawToken: string } | null {
    const dotIndex = value.indexOf('.');
    if (dotIndex === -1) return null;
    return { selector: value.slice(0, dotIndex), rawToken: value.slice(dotIndex + 1) };
  }

  // ── Access token ────────────────────────────────────────────────────────────

  generateAccessToken(userId: string, type: 'admin' | 'employee'): string {
    return this.jwtService.sign(
      { sub: userId, type, jti: this.idGen.generate() },
      { expiresIn: this.configService.get('JWT_ACCESS_EXPIRES_IN', { infer: true }) },
    );
  }

  // ── Refresh token ───────────────────────────────────────────────────────────

  generateRefreshTokenPair(): RefreshTokenPair {
    const selector = randomBytes(8).toString('base64url');
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    return { selector, rawToken, tokenHash };
  }

  async storeRefreshToken(
    userId: string,
    userType: 'admin' | 'employee',
    pair: RefreshTokenPair,
  ): Promise<void> {
    const ttlSeconds = this.configService.get('JWT_REFRESH_EXPIRES_IN', { infer: true }) ?? 604800;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    await this.prisma.refreshToken.create({
      data: {
        id: this.idGen.generate(),
        selector: pair.selector,
        tokenHash: pair.tokenHash,
        userId,
        userType,
        expiresAt,
      },
    });
  }

  /** Rotate: validate old token, mark revoked, insert new one. Returns new pair + user info.
   *  On replay (already-revoked token used): revokes ALL active tokens for that user and throws 401. */
  async rotateRefreshToken(
    cookieValue: string,
  ): Promise<{ pair: RefreshTokenPair; userId: string; userType: string }> {
    const parsed = this.parseCookie(cookieValue);
    if (!parsed) throw new UnauthorizedException({ messageKey: 'auth.invalid_refresh_token' });

    const { selector, rawToken } = parsed;
    const incomingHash = createHash('sha256').update(rawToken).digest('hex');

    const row = await this.prisma.refreshToken.findUnique({ where: { selector } });

    if (!row) throw new UnauthorizedException({ messageKey: 'auth.invalid_refresh_token' });

    if (row.revoked) {
      // Replay attack detected — revoke all active tokens for this user
      await this.revokeAllUserTokens(row.userId, row.userType);
      throw new UnauthorizedException({ messageKey: 'auth.invalid_refresh_token' });
    }

    // tokenHash checked before expiry: all failure paths return the same error,
    // preventing timing oracles that could reveal whether a token is expired vs wrong.
    if (row.tokenHash !== incomingHash) throw new UnauthorizedException({ messageKey: 'auth.invalid_refresh_token' });
    if (row.expiresAt < new Date()) throw new UnauthorizedException({ messageKey: 'auth.invalid_refresh_token' });

    const newPair = this.generateRefreshTokenPair();
    const ttlSeconds = this.configService.get('JWT_REFRESH_EXPIRES_IN', { infer: true }) ?? 604800;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    await this.prisma.$transaction([
      this.prisma.refreshToken.update({ where: { selector }, data: { revoked: true } }),
      this.prisma.refreshToken.create({
        data: {
          id: this.idGen.generate(),
          selector: newPair.selector,
          tokenHash: newPair.tokenHash,
          userId: row.userId,
          userType: row.userType,
          expiresAt,
        },
      }),
    ]);

    return { pair: newPair, userId: row.userId, userType: row.userType };
  }

  /** Best-effort: silently ignores absent cookie, invalid format, or missing selector */
  async revokeRefreshToken(cookieValue: string): Promise<void> {
    const parsed = this.parseCookie(cookieValue);
    if (!parsed) return;
    await this.prisma.refreshToken
      .update({ where: { selector: parsed.selector }, data: { revoked: true } })
      .catch(() => undefined);
  }

  async revokeAllUserTokens(userId: string, userType: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, userType, revoked: false },
      data: { revoked: true },
    });
  }

  // ── Cookie helpers ──────────────────────────────────────────────────────────

  // Cookies are split by role so admin and employee sessions can coexist in one browser jar.
  static getCookieNames(userType: 'admin' | 'employee'): { access: string; refresh: string } {
    return userType === 'admin'
      ? { access: 'hrm_admin_access_token', refresh: 'hrm_admin_refresh_token' }
      : { access: 'hrm_employee_access_token', refresh: 'hrm_employee_refresh_token' };
  }

  setAuthCookies(
    res: Response,
    accessToken: string,
    refreshCookieValue: string,
    userType: 'admin' | 'employee',
  ): void {
    const base = {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: 'strict' as const,
      path: '/',
    };
    const names = TokenService.getCookieNames(userType);
    res.cookie(names.access, accessToken, { ...base, maxAge: 900_000 });
    res.cookie(names.refresh, refreshCookieValue, { ...base, maxAge: 604_800_000 });
  }

  clearAuthCookies(res: Response, userType: 'admin' | 'employee'): void {
    const base = {
      httpOnly: true,
      secure: this.isProduction,
      sameSite: 'strict' as const,
      path: '/',
      maxAge: 0,
    };
    const names = TokenService.getCookieNames(userType);
    res.cookie(names.access, '', base);
    res.cookie(names.refresh, '', base);
  }
}
