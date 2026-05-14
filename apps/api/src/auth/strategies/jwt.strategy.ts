import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import type { JwtPayload } from '../interfaces/jwt-payload.interface';
import type { AuthUser } from '../interfaces/auth-user.interface';
import type { EnvConfig } from '../../config/env.validation';

// Cookie takes priority over Bearer header (web-first, mobile fallback).
// Path-aware: /admin/* prefers the admin cookie, /employee/* prefers the employee cookie,
// so when both cookies are present (concurrent sessions in one browser) the right one is used.
// Final role enforcement still happens via AdminGuard/EmployeeGuard reading the JWT `type` claim.
const cookieOrBearerExtractor = (req: Request): string | null => {
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  const adminCookie = cookies?.['hrm_admin_access_token'];
  const employeeCookie = cookies?.['hrm_employee_access_token'];
  const path = req.path ?? req.url ?? '';

  let fromCookie: string | undefined;
  if (path.includes('/employee/')) {
    fromCookie = employeeCookie ?? adminCookie;
  } else if (path.includes('/admin/')) {
    fromCookie = adminCookie ?? employeeCookie;
  } else {
    fromCookie = adminCookie ?? employeeCookie;
  }

  if (fromCookie) return fromCookie;
  return ExtractJwt.fromAuthHeaderAsBearerToken()(req);
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService<EnvConfig>) {
    super({
      jwtFromRequest: cookieOrBearerExtractor,
      ignoreExpiration: false,
      secretOrKey: configService.get('JWT_SECRET', { infer: true }) ?? '',
    });
  }

  validate(payload: JwtPayload): AuthUser {
    return { id: payload.sub, type: payload.type, jti: payload.jti };
  }
}
