import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthUser } from '../../auth/interfaces/auth-user.interface';

/**
 * Extract the authenticated user (set by JwtStrategy.validate).
 *
 * Without a key: returns the full `AuthUser`.
 * With a key (e.g. `@CurrentUser('id')`): returns that single property.
 */
export const CurrentUser = createParamDecorator(
  (key: keyof AuthUser | undefined, ctx: ExecutionContext) => {
    const user = ctx.switchToHttp().getRequest<Request>().user as AuthUser;
    return key ? user[key] : user;
  },
);
